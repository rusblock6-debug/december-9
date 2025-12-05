"""Enumerations for object service domain."""

from enum import Enum


class ObjectStatus(str, Enum):
    """
    Status determination logic (priority order):
    1. end_has_actual (A marker) → COMPLETED
    2. start_has_actual (A marker) → IN_PROGRESS (+ is_deviation flag if delayed)
    3. start_date exists (no A) → NOT_STARTED (+ is_deviation flag if delayed)
    4. No start date data → INSUFFICIENT_DATA
    
    is_deviation is a separate boolean flag, not a status.
    """
    COMPLETED = "completed"           # Завершено - есть маркер A у даты окончания
    IN_PROGRESS = "in_progress"       # В работе - есть маркер A у даты начала
    NOT_STARTED = "not_started"       # Не начато - есть дата начала (без A)
    INSUFFICIENT_DATA = "insufficient_data"  # Недостаточно данных - нет данных о дате начала


class HistoryEventType(str, Enum):
    STATUS_CHANGE = "status_change"
    BLOCKER_UPDATE = "blocker_update"
    PROGRESS_UPDATE = "progress_update"
    NOTE = "note"


class MapAssetType(str, Enum):
    SVG = "svg"
    RASTER = "raster"


class ImportStatus(str, Enum):
    """Status of an import operation."""
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"


class ChangeType(str, Enum):
    """Type of change made to an entity during import."""
    CREATED = "created"
    UPDATED = "updated"
    DELETED = "deleted"
