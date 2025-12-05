"""Persistence helpers for object history entries."""

from __future__ import annotations

import uuid
from typing import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ObjectHistory
from app.models.enums import HistoryEventType


class ObjectHistoryRepository:
    """Wraps queries for object history records."""

    def __init__(self, session: Session) -> None:
        self.session = session

    def get(self, history_id: int) -> ObjectHistory | None:
        return self.session.get(ObjectHistory, history_id)

    def list_for_object(self, object_id: uuid.UUID) -> Sequence[ObjectHistory]:
        stmt = (
            select(ObjectHistory)
            .where(ObjectHistory.object_id == object_id)
            .order_by(ObjectHistory.created_at.desc())
        )
        return self.session.scalars(stmt).all()

    def add(
        self,
        *,
        object_id: uuid.UUID,
        event_type: HistoryEventType,
        actor_id: uuid.UUID | None,
        actor_label: str | None,
        summary: str | None,
        payload: dict | None,
    ) -> ObjectHistory:
        history = ObjectHistory(
            object_id=object_id,
            event_type=event_type,
            actor_id=actor_id,
            actor_label=actor_label,
            summary=summary,
            payload=payload,
        )
        self.session.add(history)
        return history

