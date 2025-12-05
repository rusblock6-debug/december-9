"""Pydantic schemas for object history entries."""

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.enums import HistoryEventType


class ObjectHistoryCreate(BaseModel):
    object_id: uuid.UUID
    event_type: HistoryEventType
    actor_id: uuid.UUID | None = None
    actor_label: str | None = Field(default=None, max_length=255)
    summary: str | None = Field(default=None, max_length=500)
    payload: dict | None = None


class ObjectHistoryRead(ObjectHistoryCreate):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True

