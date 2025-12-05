from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, Field

from app.models.enums import ObjectStatus

class ProjectTaskBase(BaseModel):
    name: str
    display_code: Optional[str] = None
    level: int
    status: ObjectStatus
    completion_percentage: float = 0.0
    planned_start_date: Optional[date] = None
    planned_end_date: Optional[date] = None
    actual_start_date: Optional[date] = None
    actual_end_date: Optional[date] = None
    contractor: Optional[str] = None
    duration_days: Optional[int] = None
    attributes: Optional[dict] = None

class ProjectTaskRead(ProjectTaskBase):
    id: uuid.UUID
    project_object_id: uuid.UUID
    parent_task_id: Optional[uuid.UUID] = None
    subtasks: Optional[list[ProjectTaskRead]] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

