"""Pydantic schemas for import history."""

from datetime import datetime
from typing import Optional, List
from uuid import UUID

from pydantic import BaseModel

from app.models.enums import ImportStatus, ChangeType


class ImportSummaryStats(BaseModel):
    """Summary statistics for an import operation."""
    objects: dict  # {created: int, updated: int, unchanged: int, deleted: int, total: int, by_level: dict}
    tasks: dict    # {created: int, updated: int, unchanged: int, deleted: int, total: int, by_level: dict}


class ImportHistoryBase(BaseModel):
    """Base schema for import history."""
    filename: str
    user_email: Optional[str] = None


class ImportHistoryCreate(ImportHistoryBase):
    """Schema for creating an import history record."""
    pass


class ImportHistoryRead(ImportHistoryBase):
    """Schema for reading an import history record."""
    id: UUID
    started_at: datetime
    completed_at: Optional[datetime] = None
    status: ImportStatus
    summary_stats: Optional[dict] = None
    error_message: Optional[str] = None

    class Config:
        from_attributes = True


class ImportChangeLogBase(BaseModel):
    """Base schema for import change log."""
    entity_type: str
    entity_id: UUID
    entity_path: str
    entity_name: str
    entity_level: int
    change_type: ChangeType


class ImportChangeLogRead(ImportChangeLogBase):
    """Schema for reading an import change log entry."""
    id: int
    import_id: UUID
    old_values: Optional[dict] = None
    new_values: Optional[dict] = None
    changed_fields: Optional[List[str]] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ImportHistoryWithChanges(ImportHistoryRead):
    """Import history with change summary counts."""
    changes_summary: Optional[dict] = None  # {objects: {created: N, updated: N, deleted: N}, tasks: {...}}


class ImportHistoryList(BaseModel):
    """Paginated list of import history records."""
    items: List[ImportHistoryRead]
    total: int
    page: int
    page_size: int


class ImportComparisonResult(BaseModel):
    """Result of comparing two imports."""
    import1_id: UUID
    import2_id: UUID
    objects_diff: dict  # {added: [], removed: [], changed: []}
    tasks_diff: dict    # {added: [], removed: [], changed: []}


