from typing import Dict, List, Optional, Literal
from pydantic import BaseModel


class ImportConfig(BaseModel):
    """Simplified import configuration - colors no longer used."""
    skip_header_row: bool = True  # First row is header (skip it)
    root_row_behavior: Literal["skip", "create_root", "ignore"] = "create_root"  # What to do with first-level object


class AnalysisResult(BaseModel):
    """Analysis result with row and level statistics only."""
    total_rows: int
    objects_count: int
    tasks_count: int
    object_levels: List[int]  # Levels found for objects
    task_levels: List[int]  # Levels found for tasks
    sample_objects: Dict[int, str]  # Sample object name per level
    sample_tasks: Dict[int, str]  # Sample task name per level
