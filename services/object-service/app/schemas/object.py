"""Pydantic schemas for project objects."""

import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field

from app.models.enums import ObjectStatus
from .surface import ObjectGeometryRead


class ProjectObjectBase(BaseModel):
    name: str = Field(max_length=255)
    status: ObjectStatus
    blocker: str | None = Field(default=None, max_length=1_000)
    contract_end_date: date | None = None
    actual_end_date: date | None = None
    lead_lag_days: int | None = None
    completion_percentage: float = Field(ge=0, le=100, default=0)
    documentation_status: str | None = Field(default=None, max_length=255)
    documentation_payload: dict | None = None
    attributes: dict | None = None
    display_number: str | None = None


class ProjectObjectCreate(ProjectObjectBase):
    parent_id: uuid.UUID | None = None
    sort_index: int | None = None


class ProjectObjectUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=255)
    status: ObjectStatus | None = None
    blocker: str | None = Field(default=None, max_length=1_000)
    contract_end_date: date | None = None
    actual_end_date: date | None = None
    lead_lag_days: int | None = None
    completion_percentage: float | None = Field(default=None, ge=0, le=100)
    documentation_status: str | None = Field(default=None, max_length=255)
    documentation_payload: dict | None = None
    attributes: dict | None = None
    parent_id: uuid.UUID | None = None
    sort_index: int | None = None
    display_number: str | None = None


class ProjectObjectRead(ProjectObjectBase):
    id: uuid.UUID
    parent_id: uuid.UUID | None
    path: str
    level: int
    sort_index: int
    created_at: datetime
    updated_at: datetime
    geometry: list["ObjectGeometryRead"] | None = None
    geometries: list["ObjectGeometryRead"] | None = None  # Добавляем явное поле geometries
    children: list["ProjectObjectRead"] | None = None
    attributes: dict | None = None

    class Config:
        from_attributes = True

