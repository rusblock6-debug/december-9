"""Business logic for managing dashboard objects."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.events import RedisEventClient
from app.models import ObjectGeometry, ProjectObject
from app.models.enums import HistoryEventType
from app.repositories import (
    ObjectHistoryRepository,
    ObjectRepository,
    SurfaceRepository,
)
from app.schemas.object import ProjectObjectCreate, ProjectObjectUpdate
from app.schemas.surface import ObjectGeometryCreate


@dataclass
class ObjectService:
    """Coordinates object persistence, hierarchy and events."""

    session: Session
    events: RedisEventClient | None = None

    def __post_init__(self) -> None:
        self.settings = get_settings()
        self.object_repo = ObjectRepository(self.session)
        self.history_repo = ObjectHistoryRepository(self.session)
        self.surface_repo = SurfaceRepository(self.session)
        if self.events is None:
            self.events = RedisEventClient(
                url=self.settings.redis_url, prefix=self.settings.redis_channel_prefix
            )

    async def create_object(
        self,
        data: ProjectObjectCreate,
        *,
        actor_id: uuid.UUID | None = None,
        actor_label: str | None = None,
    ) -> ProjectObject:
        parent = self.object_repo.get(data.parent_id) if data.parent_id else None
        new_level = (parent.level + 1) if parent else 0
        if new_level > 3:
            raise ValueError("Maximum hierarchy depth (4 levels) exceeded")

        project_object = ProjectObject(
            parent=parent,
            parent_id=parent.id if parent else None,
            name=data.name,
            status=data.status,
            blocker=data.blocker,
            contract_end_date=data.contract_end_date,
            actual_end_date=data.actual_end_date,
            lead_lag_days=data.lead_lag_days,
            completion_percentage=data.completion_percentage,
            documentation_status=data.documentation_status,
            documentation_payload=data.documentation_payload,
            attributes=data.attributes or {},
            display_number=data.display_number,
        )
        self.object_repo.ensure_path(project_object)
        if data.sort_index is not None:
            project_object.sort_index = data.sort_index
        self._recalculate_lead_lag(project_object)
        self.object_repo.add(project_object)
        self.session.flush()
        self.session.refresh(project_object)

        self.history_repo.add(
            object_id=project_object.id,
            event_type=HistoryEventType.NOTE,
            actor_id=actor_id,
            actor_label=actor_label,
            summary="Создан объект",
            payload={"status": project_object.status},
        )

        await self._publish(
            {
                "type": "object.created",
                "object_id": str(project_object.id),
                "parent_id": str(project_object.parent_id) if project_object.parent_id else None,
                "level": project_object.level,
                "status": project_object.status,
                "name": project_object.name,
            }
        )

        return project_object

    async def update_object(
        self,
        object_id: uuid.UUID,
        data: ProjectObjectUpdate,
        *,
        actor_id: uuid.UUID | None = None,
        actor_label: str | None = None,
    ) -> ProjectObject:
        project_object = self.object_repo.get(object_id)
        if project_object is None:
            raise LookupError("Object not found")

        changes: dict[str, Any] = {}

        if data.name is not None and data.name != project_object.name:
            project_object.name = data.name
            self.object_repo.ensure_path(project_object)
            changes["name"] = data.name

        if data.status is not None and data.status != project_object.status:
            project_object.status = data.status
            changes["status"] = data.status

        if data.blocker is not None:
            project_object.blocker = data.blocker
            changes["blocker"] = data.blocker

        for field in (
            "contract_end_date",
            "actual_end_date",
            "lead_lag_days",
            "completion_percentage",
            "documentation_status",
            "documentation_payload",
            "attributes",
            "display_number",
        ):
            value = getattr(data, field)
            if value is not None:
                setattr(project_object, field, value)
                changes[field] = value

        if data.parent_id is not None and data.parent_id != project_object.parent_id:
            new_parent = self.object_repo.get(data.parent_id)
            if new_parent is None:
                raise LookupError("Parent object not found")
            self.object_repo.reassign_parent(project_object, new_parent)
            changes["parent_id"] = str(new_parent.id)

        if data.sort_index is not None:
            project_object.sort_index = data.sort_index
            changes["sort_index"] = data.sort_index

        if changes:
            event_type = (
                HistoryEventType.STATUS_CHANGE
                if "status" in changes
                else HistoryEventType.NOTE
            )
            self._recalculate_lead_lag(project_object)
            self.history_repo.add(
                object_id=project_object.id,
                event_type=event_type,
                actor_id=actor_id,
                actor_label=actor_label,
                summary="Обновлены параметры объекта",
                payload=changes,
            )

            await self._publish(
                {
                    "type": "object.updated",
                    "object_id": str(project_object.id),
                    "changes": changes,
                }
            )

        return project_object

    async def record_progress(
        self,
        object_id: uuid.UUID,
        completion_percentage: float,
        *,
        actor_id: uuid.UUID | None = None,
        actor_label: str | None = None,
    ) -> ProjectObject:
        if completion_percentage < 0 or completion_percentage > 100:
            raise ValueError("Completion percentage must be between 0 and 100")
        project_object = self.object_repo.get(object_id)
        if project_object is None:
            raise LookupError("Object not found")
        project_object.completion_percentage = completion_percentage
        self._recalculate_lead_lag(project_object)
        self.history_repo.add(
            object_id=project_object.id,
            event_type=HistoryEventType.PROGRESS_UPDATE,
            actor_id=actor_id,
            actor_label=actor_label,
            summary="Обновлен процент готовности",
            payload={"completion_percentage": completion_percentage},
        )

        await self._publish(
            {
                "type": "object.progress_updated",
                "object_id": str(project_object.id),
                "completion_percentage": completion_percentage,
            }
        )

        return project_object

    async def delete_object(
        self,
        object_id: uuid.UUID,
        *,
        actor_id: uuid.UUID | None = None,
        actor_label: str | None = None,
    ) -> ProjectObject:
        project_object = self.object_repo.get(object_id)
        if project_object is None:
            raise LookupError("Object not found")

        self.object_repo.delete(project_object)
        
        await self._publish(
            {
                "type": "object.deleted",
                "object_id": str(project_object.id),
                "actor_id": str(actor_id) if actor_id else None,
            }
        )

        return project_object

    async def attach_geometry(
        self,
        object_id: uuid.UUID,
        data: ObjectGeometryCreate,
    ) -> ObjectGeometry:
        project_object = self.object_repo.get(object_id)
        if project_object is None:
            raise LookupError("Object not found")
        surface = self.surface_repo.get_surface(data.surface_id)
        if surface is None:
            raise LookupError("Surface not found")

        geometry = self.surface_repo.attach_geometry(
            project_object=project_object,
            surface=surface,
            geometry=data.geometry,
            hotspot_metadata=data.hotspot_metadata,
            display_order=data.display_order,
        )

        await self._publish(
            {
                "type": "object.geometry_updated",
                "object_id": str(project_object.id),
                "surface_id": str(surface.id),
            }
        )

        return geometry

    async def _publish(self, payload: dict[str, Any]) -> None:
        if not self.events:
            return
        await self.events.publish(self.settings.object_event_channel, payload)

    def _recalculate_lead_lag(self, project_object: ProjectObject) -> None:
        if (
            project_object.contract_end_date
            and project_object.actual_end_date
        ):
            delta = project_object.actual_end_date - project_object.contract_end_date
            project_object.lead_lag_days = delta.days

