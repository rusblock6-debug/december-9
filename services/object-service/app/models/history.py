"""Models capturing object history entries."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import DateTime, Enum, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.db.base import Base
from .enums import HistoryEventType

if TYPE_CHECKING:
    from .object import ProjectObject


class ObjectHistory(Base):
    """Audit trail entry for a project object."""

    __tablename__ = "object_history"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    object_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("objects.id", ondelete="CASCADE"), nullable=False
    )
    event_type: Mapped[HistoryEventType] = mapped_column(
        Enum(HistoryEventType, name="historyevent", native_enum=False), nullable=False
    )
    actor_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True))
    actor_label: Mapped[Optional[str]] = mapped_column(String(255))
    summary: Mapped[Optional[str]] = mapped_column(String(500))
    payload: Mapped[Optional[dict]] = mapped_column(JSONB)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    object: Mapped["ProjectObject"] = relationship(
        "ProjectObject", back_populates="history_entries", lazy="joined"
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"ObjectHistory(id={self.id}, object_id={self.object_id!s}, event={self.event_type})"
