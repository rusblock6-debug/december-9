"""Core domain models for hierarchical objects."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Boolean, Date, DateTime, Enum, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.db.base import Base
from .enums import ObjectStatus

if TYPE_CHECKING:  # pragma: no cover
    from .history import ObjectHistory
    from .surface import ObjectGeometry
    from .task import ProjectTask


class ProjectObject(Base):
    """Represents an entity on the construction dashboard."""

    __tablename__ = "objects"
    __table_args__ = (
        UniqueConstraint("path", name="uq_object_path"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    parent_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("objects.id", ondelete="SET NULL"), nullable=True
    )

    path: Mapped[str] = mapped_column(String(1000), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    level: Mapped[int] = mapped_column(Integer, nullable=False)
    sort_index: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    display_number: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)

    status: Mapped[ObjectStatus] = mapped_column(
        Enum(ObjectStatus, name="objectstatus", native_enum=False), nullable=False
    )
    is_deviation: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    blocker: Mapped[Optional[str]] = mapped_column(Text)

    contract_end_date: Mapped[Optional[date]] = mapped_column(Date())
    actual_end_date: Mapped[Optional[date]] = mapped_column(Date())
    lead_lag_days: Mapped[Optional[int]] = mapped_column(Integer)
    completion_percentage: Mapped[float] = mapped_column(
        Numeric(5, 2), nullable=False, default=0.0, server_default=text("0")
    )
    documentation_status: Mapped[Optional[str]] = mapped_column(String(255))
    documentation_payload: Mapped[Optional[dict]] = mapped_column(JSONB)

    history_snapshot: Mapped[Optional[dict]] = mapped_column(JSONB)
    attributes: Mapped[Optional[dict]] = mapped_column(JSONB)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    parent: Mapped[Optional["ProjectObject"]] = relationship(
        "ProjectObject",
        remote_side="ProjectObject.id",
        back_populates="children",
    )
    children: Mapped[list["ProjectObject"]] = relationship(
        "ProjectObject",
        back_populates="parent",
        cascade="all, delete-orphan",
        order_by="ProjectObject.sort_index",
    )

    history_entries: Mapped[list["ObjectHistory"]] = relationship(
        "ObjectHistory",
        back_populates="object",
        cascade="all, delete-orphan",
        order_by="ObjectHistory.created_at.desc()",
    )

    geometries: Mapped[list["ObjectGeometry"]] = relationship(
        "ObjectGeometry",
        back_populates="project_object",
        cascade="all, delete-orphan",
    )

    tasks: Mapped[list["ProjectTask"]] = relationship(
        "ProjectTask",
        back_populates="project_object",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:  # pragma: no cover - representation helper
        return f"ProjectObject(id={self.id!s}, name={self.name!r}, level={self.level})"
