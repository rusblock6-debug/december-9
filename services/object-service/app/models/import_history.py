"""Models for tracking import history and changes."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional, List

from sqlalchemy import DateTime, Enum, ForeignKey, String, Text, Integer
from sqlalchemy.dialects.postgresql import JSONB, UUID, ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.db.base import Base
from .enums import ImportStatus, ChangeType


class ImportHistory(Base):
    """Record of a schedule import operation."""

    __tablename__ = "import_history"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    filename: Mapped[str] = mapped_column(String(500), nullable=False)
    user_email: Mapped[Optional[str]] = mapped_column(String(255))
    
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    
    status: Mapped[ImportStatus] = mapped_column(
        Enum(ImportStatus, name="importstatus", native_enum=False),
        nullable=False,
        default=ImportStatus.PENDING
    )
    
    # Summary statistics after import completes
    summary_stats: Mapped[Optional[dict]] = mapped_column(JSONB)
    
    # Error message if import failed
    error_message: Mapped[Optional[str]] = mapped_column(Text)
    
    # Relationship to detailed change logs
    change_logs: Mapped[List["ImportChangeLog"]] = relationship(
        "ImportChangeLog",
        back_populates="import_record",
        cascade="all, delete-orphan",
        lazy="dynamic"
    )

    def __repr__(self) -> str:
        return f"ImportHistory(id={self.id}, filename={self.filename}, status={self.status})"


class ImportChangeLog(Base):
    """Detailed log of changes made during an import."""

    __tablename__ = "import_change_log"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    import_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("import_history.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    
    entity_type: Mapped[str] = mapped_column(String(50), nullable=False)  # 'object' or 'task'
    entity_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    entity_path: Mapped[str] = mapped_column(String(2000), nullable=False)
    entity_name: Mapped[str] = mapped_column(String(1000), nullable=False)
    entity_level: Mapped[int] = mapped_column(Integer, nullable=False)
    
    change_type: Mapped[ChangeType] = mapped_column(
        Enum(ChangeType, name="changetype", native_enum=False),
        nullable=False
    )
    
    # For updates: track what changed
    old_values: Mapped[Optional[dict]] = mapped_column(JSONB)
    new_values: Mapped[Optional[dict]] = mapped_column(JSONB)
    changed_fields: Mapped[Optional[List[str]]] = mapped_column(ARRAY(String))
    
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    
    # Relationship back to import record
    import_record: Mapped["ImportHistory"] = relationship(
        "ImportHistory",
        back_populates="change_logs"
    )

    def __repr__(self) -> str:
        return f"ImportChangeLog(id={self.id}, entity={self.entity_type}, change={self.change_type})"


