"""Data access helpers for project objects."""

from __future__ import annotations

import re
import uuid
from typing import Iterable, Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import ObjectGeometry, ProjectObject
from app.models.enums import ObjectStatus


SLUG_PATTERN = re.compile(r"[^a-z0-9]+")


class ObjectRepository:
    """Encapsulates hierarchical object persistence."""

    def __init__(self, session: Session) -> None:
        self.session = session

    def get(self, object_id: uuid.UUID) -> ProjectObject | None:
        return self.session.get(ProjectObject, object_id)

    def list_children(self, parent_id: uuid.UUID | None) -> Sequence[ProjectObject]:
        stmt = (
            select(ProjectObject)
            .where(ProjectObject.parent_id == parent_id)
            .order_by(ProjectObject.sort_index)
        )
        return self.session.scalars(stmt).all()

    def list_root(self) -> Sequence[ProjectObject]:
        return self.list_children(parent_id=None)

    def add(self, project_object: ProjectObject) -> ProjectObject:
        if project_object.sort_index == 0:
            project_object.sort_index = self._next_sort_index(project_object.parent_id)
        self.session.add(project_object)
        return project_object

    def delete(self, project_object: ProjectObject) -> None:
        self.session.delete(project_object)

    def ensure_path(self, project_object: ProjectObject) -> ProjectObject:
        slug = self._slugify(project_object.name)
        parent_path = project_object.parent.path if project_object.parent else None
        project_object.path = f"{parent_path}/{slug}" if parent_path else slug
        project_object.level = (project_object.parent.level + 1) if project_object.parent else 0
        return project_object

    def reassign_parent(
        self, project_object: ProjectObject, new_parent: ProjectObject | None
    ) -> ProjectObject:
        project_object.parent = new_parent
        project_object.parent_id = new_parent.id if new_parent else None
        return self.ensure_path(project_object)

    def update_status(
        self, project_object: ProjectObject, status: ObjectStatus
    ) -> ProjectObject:
        project_object.status = status
        return project_object

    def attach_geometries(
        self, project_object: ProjectObject, geometries: Iterable[ObjectGeometry]
    ) -> ProjectObject:
        project_object.geometries = list(geometries)
        return project_object

    def _next_sort_index(self, parent_id: uuid.UUID | None) -> int:
        stmt = select(func.max(ProjectObject.sort_index)).where(
            ProjectObject.parent_id == parent_id
        )
        current = self.session.scalar(stmt)
        return int(current or 0) + 1

    def _slugify(self, value: str) -> str:
        value = value.lower().strip()
        value = SLUG_PATTERN.sub("-", value)
        return value.strip("-") or "object"

