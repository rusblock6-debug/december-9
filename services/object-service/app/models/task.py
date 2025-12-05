from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Boolean, Date, DateTime, Enum, ForeignKey, Integer, Numeric, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.db.base import Base
from .enums import ObjectStatus

if TYPE_CHECKING:
    from .object import ProjectObject

class ProjectTask(Base):
    """Represents a task or work item in the construction schedule."""

    __tablename__ = "tasks"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    
    # Hierarchy
    project_object_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("objects.id", ondelete="CASCADE"), nullable=False
    )
    parent_task_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True
    )
    
    # Basic Info
    name: Mapped[str] = mapped_column(String(500), nullable=False)
    display_code: Mapped[Optional[str]] = mapped_column(String(100))  # The Identifier from Excel
    level: Mapped[int] = mapped_column(Integer, nullable=False)  # Excel outline level
    
    # Status & Progress
    status: Mapped[ObjectStatus] = mapped_column(
        Enum(ObjectStatus, name="objectstatus", native_enum=False), 
        default=ObjectStatus.IN_PROGRESS,
        nullable=False
    )
    is_deviation: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    completion_percentage: Mapped[float] = mapped_column(
        Numeric(5, 2), nullable=False, default=0.0, server_default=text("0")
    )
    
    # Dates
    planned_start_date: Mapped[Optional[date]] = mapped_column(Date())
    planned_end_date: Mapped[Optional[date]] = mapped_column(Date())
    actual_start_date: Mapped[Optional[date]] = mapped_column(Date())
    actual_end_date: Mapped[Optional[date]] = mapped_column(Date())
    
    # Metadata
    contractor: Mapped[Optional[str]] = mapped_column(String(255))
    duration_days: Mapped[Optional[int]] = mapped_column(Integer)
    
    attributes: Mapped[Optional[dict]] = mapped_column(JSONB)
    
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    project_object: Mapped["ProjectObject"] = relationship("ProjectObject", back_populates="tasks")
    
    parent_task: Mapped[Optional["ProjectTask"]] = relationship(
        "ProjectTask",
        remote_side="ProjectTask.id",
        back_populates="subtasks",
    )
    subtasks: Mapped[list["ProjectTask"]] = relationship(
        "ProjectTask",
        back_populates="parent_task",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return f"ProjectTask(id={self.id!s}, name={self.name!r}, code={self.display_code!r})"
