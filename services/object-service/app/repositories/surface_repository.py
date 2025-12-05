"""Repository helpers for dashboard surfaces and geometries."""

from __future__ import annotations

import uuid
from typing import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import DashboardSurface, ObjectGeometry, ProjectObject


class SurfaceRepository:
    """Encapsulates persistence for surfaces and geometry overlays."""

    def __init__(self, session: Session) -> None:
        self.session = session

    def get_surface(self, surface_id: uuid.UUID) -> DashboardSurface | None:
        return self.session.get(DashboardSurface, surface_id)

    def list_surfaces(self, *, level: int | None = None) -> Sequence[DashboardSurface]:
        stmt = select(DashboardSurface)
        if level is not None:
            stmt = stmt.where(DashboardSurface.level == level)
        stmt = stmt.order_by(DashboardSurface.level, DashboardSurface.created_at)
        return self.session.scalars(stmt).all()

    def add_surface(self, surface: DashboardSurface) -> DashboardSurface:
        self.session.add(surface)
        return surface

    def delete_surface(self, surface: DashboardSurface) -> None:
        self.session.delete(surface)

    def list_geometries(self, object_id: uuid.UUID) -> Sequence[ObjectGeometry]:
        stmt = select(ObjectGeometry).where(ObjectGeometry.object_id == object_id)
        return self.session.scalars(stmt).all()

    def attach_geometry(
        self,
        *,
        project_object: ProjectObject,
        surface: DashboardSurface,
        geometry: dict,
        hotspot_metadata: dict | None = None,
        display_order: int = 0,
    ) -> ObjectGeometry:
        obj_geometry = ObjectGeometry(
            project_object=project_object,
            surface=surface,
            geometry=geometry,
            hotspot_metadata=hotspot_metadata,
            display_order=display_order,
        )
        self.session.add(obj_geometry)
        return obj_geometry

