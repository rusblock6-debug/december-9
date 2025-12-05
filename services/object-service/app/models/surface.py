"""Models for dashboard surfaces and geometry overlays."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, Numeric, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.db.base import Base
from .enums import MapAssetType

if TYPE_CHECKING:  # pragma: no cover
    from .object import ProjectObject


class DashboardSurface(Base):
    """Background map or image that hosts objects for a given level."""

    __tablename__ = "dashboard_surfaces"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    level: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    asset_type: Mapped[MapAssetType] = mapped_column(
        Enum(MapAssetType, name="mapassettype", native_enum=False), nullable=False
    )
    asset_uri: Mapped[str] = mapped_column(String(500), nullable=False)
    thumbnail_uri: Mapped[Optional[str]] = mapped_column(String(500))
    width: Mapped[Optional[float]] = mapped_column(Numeric(10, 2))
    height: Mapped[Optional[float]] = mapped_column(Numeric(10, 2))
    attributes: Mapped[Optional[dict]] = mapped_column(JSONB)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    geometries: Mapped[list["ObjectGeometry"]] = relationship(
        "ObjectGeometry",
        back_populates="surface",
        cascade="all, delete-orphan",
    )


class ObjectGeometry(Base):
    """Associates a project object with coordinates on a surface."""

    __tablename__ = "object_geometries"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    object_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("objects.id", ondelete="CASCADE"), nullable=False
    )
    surface_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("dashboard_surfaces.id", ondelete="CASCADE"), nullable=False
    )
    geometry: Mapped[dict] = mapped_column(JSONB, nullable=False)
    hotspot_metadata: Mapped[Optional[dict]] = mapped_column(JSONB)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    project_object: Mapped["ProjectObject"] = relationship(
        "ProjectObject",
        back_populates="geometries",
    )
    surface: Mapped[DashboardSurface] = relationship(
        DashboardSurface, back_populates="geometries"
    )
