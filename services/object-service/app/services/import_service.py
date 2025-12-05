
import re
import uuid
from datetime import date, datetime
from typing import Any, BinaryIO, Dict, List, Optional, Tuple

import openpyxl
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.enums import ObjectStatus, ImportStatus, ChangeType
from app.models.object import ProjectObject
from app.models.task import ProjectTask
from app.models.import_history import ImportHistory, ImportChangeLog
from app.schemas.import_schema import ImportConfig, AnalysisResult

# Number of leading spaces that represent one level of nesting
SPACES_PER_LEVEL = 2


class ImportService:
    def __init__(self, db: Session):
        self.db = db

    def _count_leading_spaces(self, text: str) -> int:
        """Count leading spaces to determine nesting level."""
        if not text:
            return 0
        return len(text) - len(text.lstrip(' '))

    def _classify_row_by_structure(self, row) -> Tuple[str, int, str, str]:
        """
        Classify row by structure (not colors).
        
        Objects: column B is empty, column A contains "CODE  NAME"
        Tasks: column B has content (code in A, name in B)
        
        Returns: (type, level, code, name)
        """
        col_a = self._get_cell_val(row[0]) or ""
        col_b = self._get_cell_val(row[1]) if len(row) > 1 else None
        
        # Calculate level from leading spaces
        indent = self._count_leading_spaces(col_a)
        level = indent // SPACES_PER_LEVEL + 1
        
        col_a_stripped = col_a.strip()
        
        if not col_a_stripped and not col_b:
            return ("skip", 0, "", "")
        
        if col_b:
            # Task: code in A, name in B
            return ("task", level, col_a_stripped, col_b.strip() if col_b else "")
        else:
            # Object: code and name in A, separated by 2+ spaces
            parts = re.split(r'\s{2,}', col_a_stripped, maxsplit=1)
            code = parts[0]
            name = (parts[1].strip() if len(parts) > 1 else code).strip()
            return ("object", level, code, name)

    def analyze_schedule(self, file_content: BinaryIO) -> AnalysisResult:
        """Analyze Excel file to get structure statistics (no colors)."""
        wb = openpyxl.load_workbook(file_content, data_only=False, read_only=False)
        ws = wb.active

        total_rows = 0
        objects_count = 0
        tasks_count = 0
        object_levels_set: set = set()
        task_levels_set: set = set()
        sample_objects_by_level: Dict[int, str] = {}
        sample_tasks_by_level: Dict[int, str] = {}

        for row_idx, row in enumerate(ws.iter_rows(min_row=1), start=1):
            # Skip header row
            if row_idx == 1:
                continue
                
            item_type, level, code, name = self._classify_row_by_structure(row)
            
            if item_type == "skip":
                continue

            total_rows += 1
            
            if item_type == "object":
                objects_count += 1
                object_levels_set.add(level)
                # Store first example for this level
                if level not in sample_objects_by_level:
                    display_name = f"{code} - {name}" if code != name else name
                    sample_objects_by_level[level] = display_name
            elif item_type == "task":
                tasks_count += 1
                task_levels_set.add(level)
                # Store first example for this level
                if level not in sample_tasks_by_level:
                    sample_tasks_by_level[level] = f"{code}: {name}"

        return AnalysisResult(
            total_rows=total_rows,
            objects_count=objects_count,
            tasks_count=tasks_count,
            object_levels=sorted(list(object_levels_set)),
            task_levels=sorted(list(task_levels_set)),
            sample_objects=sample_objects_by_level,
            sample_tasks=sample_tasks_by_level,
        )

    def import_schedule(
        self, 
        file_content: BinaryIO, 
        config: Optional[ImportConfig] = None,
        filename: str = "unknown.xlsx",
        user_email: Optional[str] = None
    ) -> dict:
        """Import schedule from Excel file using structure-based classification."""
        if config is None:
            config = ImportConfig()

        # Create import history record
        import_record = ImportHistory(
            filename=filename,
            user_email=user_email,
            status=ImportStatus.PENDING
        )
        self.db.add(import_record)
        self.db.flush()

        # 1. Load existing objects and tasks
        existing_objects = self._load_existing_objects()
        existing_tasks = self._load_existing_tasks()
        
        seen_object_paths = set()
        seen_task_paths = set()

        # 2. Load workbook
        wb = openpyxl.load_workbook(file_content, data_only=False)
        ws = wb.active

        # 3. Iterate and build hierarchy
        stats = {
            "objects": {"created": 0, "updated": 0, "unchanged": 0, "deleted": 0, "total": 0, "by_level": {}},
            "tasks": {"created": 0, "updated": 0, "unchanged": 0, "deleted": 0, "total": 0, "by_level": {}}
        }
        
        def update_stats(entity_type, status, level):
            s = stats[entity_type]
            s[status] += 1
            s["total"] += 1
            if level not in s["by_level"]:
                s["by_level"][level] = {"created": 0, "updated": 0, "unchanged": 0, "deleted": 0, "total": 0}
            s["by_level"][level][status] += 1
            s["by_level"][level]["total"] += 1
        
        object_ancestors: Dict[int, ProjectObject] = {}
        task_ancestors: Dict[int, ProjectTask] = {}
        
        current_scope_object: Optional[ProjectObject] = None
        
        object_path_segments: Dict[int, str] = {}
        task_path_segments: Dict[int, str] = {}

        first_level_object_seen = False
        
        for row_idx, row in enumerate(ws.iter_rows(min_row=1), start=1):
            # Skip header row (usually row 1 contains column titles)
            if row_idx == 1 and config.skip_header_row:
                continue
            
            # Classify by structure
            item_type, display_level, code, name = self._classify_row_by_structure(row)
            
            # Handle first-level object (root of project hierarchy)
            if item_type == "object" and display_level == 1 and not first_level_object_seen:
                first_level_object_seen = True
                if config.root_row_behavior == "skip":
                    continue  # Skip the root object entirely
            
            if item_type == "skip":
                continue
            
            # Parse dates according to column mapping:
            # E = Начало (Start), F = Окончание (End) - may have 'A' marker
            # G = Начало по ЦП (Planned Start), H = Окончание по ЦП (Planned End)
            start_raw = self._get_cell_val(row[4]) if len(row) > 4 else None
            end_raw = self._get_cell_val(row[5]) if len(row) > 5 else None
            planned_start_raw = self._get_cell_val(row[6]) if len(row) > 6 else None
            planned_end_raw = self._get_cell_val(row[7]) if len(row) > 7 else None
            
            # Parse dates with 'A' marker detection
            # 'A' marker means the date is actualized (work actually started/ended)
            start_date, start_has_actual = self._parse_date_with_actual(start_raw)
            end_date, end_has_actual = self._parse_date_with_actual(end_raw)
            planned_start_date, _ = self._parse_date_with_actual(planned_start_raw)
            planned_end_date, _ = self._parse_date_with_actual(planned_end_raw)
            
            # Always store dates from columns E/F as actual dates (they represent current state)
            # The 'A' marker is used for STATUS determination, not for date storage
            actual_start_date = start_date
            actual_end_date = end_date
            
            # Determine status and deviation flag based on 'A' markers and dates:
            # 1. COMPLETED: 'A' in End (work is actually finished, no deviation)
            # 2. IN_PROGRESS: 'A' in Start → check deviation by END dates
            # 3. NOT_STARTED: has start date (no A) → check deviation by START dates
            # 4. INSUFFICIENT_DATA: no start date data
            status, is_deviation = self._determine_status(
                start_has_actual, 
                end_has_actual,
                start_date,
                end_date,
                planned_start_date,
                planned_end_date
            )

            if item_type == "object":
                # Reset task context when we encounter a new object
                task_path_segments.clear()
                task_ancestors.clear()
                
                # Build object hierarchy
                path_segment = code if code else name
                
                display_number = None
                # Extract display number from parentheses (supports "10", "10.11", "10.20.1" etc.)
                for text_val in [code, name]:
                    if text_val:
                        number_match = re.search(r'\(([\d.]+)\)', text_val)
                        if number_match:
                            display_number = number_match.group(1)
                            break
                
                # Clean name from display number
                clean_name = name
                if display_number is not None:
                    clean_name = re.sub(r'\s*\([\d.]+\)\s*', '', name).strip()
                
                # Calculate lead/lag days
                lead_lag_days = None
                if actual_end_date and planned_end_date:
                    delta = actual_end_date - planned_end_date
                    lead_lag_days = delta.days
                
                # Clean ancestors at this level and above
                for lvl in list(object_path_segments.keys()):
                    if lvl >= display_level:
                        del object_path_segments[lvl]
                        if lvl in object_ancestors:
                            del object_ancestors[lvl]
                
                object_path_segments[display_level] = path_segment
                full_path = "/".join(object_path_segments[lvl] for lvl in sorted(object_path_segments.keys()))
                
                parent_obj = None
                if display_level > 1:
                    potential_parents = [obj for lvl, obj in object_ancestors.items() if lvl < display_level]
                    if potential_parents:
                        potential_parents.sort(key=lambda x: x.level, reverse=True)
                        parent_obj = potential_parents[0]
                
                # Create/Update Object
                if full_path in existing_objects:
                    obj = existing_objects[full_path]
                    
                    new_data = {
                        "name": clean_name,
                        "level": display_level,
                        "display_number": display_number,
                        "status": status,
                        "is_deviation": is_deviation,
                        "contract_end_date": planned_end_date,
                        "actual_end_date": actual_end_date,
                        "lead_lag_days": lead_lag_days,
                        "parent_id": parent_obj.id if parent_obj else None,
                        "attributes": {
                            "code": code,
                            "contract_start_date": planned_start_date.isoformat() if planned_start_date else None,
                            "actual_start_date": actual_start_date.isoformat() if actual_start_date else None,
                        }
                    }
                    
                    if self._has_object_changed(obj, new_data):
                        obj.name = new_data["name"]
                        obj.level = new_data["level"]
                        obj.display_number = new_data["display_number"]
                        obj.status = new_data["status"]
                        obj.is_deviation = new_data["is_deviation"]
                        obj.contract_end_date = new_data["contract_end_date"]
                        obj.actual_end_date = new_data["actual_end_date"]
                        obj.lead_lag_days = new_data["lead_lag_days"]
                        obj.parent_id = new_data["parent_id"]
                        # Create NEW dict to ensure SQLAlchemy detects the change
                        obj.attributes = {**(obj.attributes or {}), **new_data["attributes"]}
                        update_stats("objects", "updated", display_level)
                    else:
                        update_stats("objects", "unchanged", display_level)
                else:
                    obj = ProjectObject(
                        name=clean_name,
                        level=display_level,
                        path=full_path,
                        display_number=display_number,
                        status=status,
                        is_deviation=is_deviation,
                        contract_end_date=planned_end_date,
                        actual_end_date=actual_end_date,
                        lead_lag_days=lead_lag_days,
                        parent_id=parent_obj.id if parent_obj else None,
                        attributes={
                            "code": code,
                            "contract_start_date": planned_start_date.isoformat() if planned_start_date else None,
                            "actual_start_date": actual_start_date.isoformat() if actual_start_date else None,
                        },
                    )
                    self.db.add(obj)
                    self.db.flush()
                    existing_objects[full_path] = obj
                    update_stats("objects", "created", display_level)
                
                seen_object_paths.add(full_path)
                object_ancestors[display_level] = obj
                current_scope_object = obj
                
            elif item_type == "task":
                if not current_scope_object:
                    continue
                
                path_segment = code if code else name
                
                for lvl in list(task_path_segments.keys()):
                    if lvl >= display_level:
                        del task_path_segments[lvl]
                        if lvl in task_ancestors:
                            del task_ancestors[lvl]
                
                task_path_segments[display_level] = path_segment
                full_path = f"{current_scope_object.path}/" + "/".join(
                    task_path_segments[lvl] for lvl in sorted(task_path_segments.keys())
                )
                
                parent_task = None
                if display_level > 1:
                    potential_parents = [t for lvl, t in task_ancestors.items() if lvl < display_level]
                    if potential_parents:
                        potential_parents.sort(key=lambda x: x.level, reverse=True)
                        parent_task = potential_parents[0]
                
                contractor = self._get_cell_val(row[2]) if len(row) > 2 else None
                
                if full_path in existing_tasks:
                    task = existing_tasks[full_path]
                    
                    new_data = {
                        "name": name,
                        "level": display_level,
                        "status": status.value,
                        "is_deviation": is_deviation,
                        "planned_start_date": planned_start_date,
                        "planned_end_date": planned_end_date,
                        "actual_start_date": actual_start_date,
                        "actual_end_date": actual_end_date,
                        "contractor": contractor,
                        "parent_task_id": parent_task.id if parent_task else None,
                        "attributes": {
                            "path": full_path,
                            "code": code
                        }
                    }
                    
                    if self._has_task_changed(task, new_data):
                        task.name = new_data["name"]
                        task.level = new_data["level"]
                        task.status = new_data["status"]
                        task.is_deviation = new_data["is_deviation"]
                        task.planned_start_date = new_data["planned_start_date"]
                        task.planned_end_date = new_data["planned_end_date"]
                        task.actual_start_date = new_data["actual_start_date"]
                        task.actual_end_date = new_data["actual_end_date"]
                        task.contractor = new_data["contractor"]
                        task.parent_task_id = new_data["parent_task_id"]
                        # Create NEW dict to ensure SQLAlchemy detects the change
                        task.attributes = {**(task.attributes or {}), **new_data["attributes"]}
                        update_stats("tasks", "updated", display_level)
                    else:
                        update_stats("tasks", "unchanged", display_level)
                else:
                    task = ProjectTask(
                        project_object_id=current_scope_object.id,
                        parent_task_id=parent_task.id if parent_task else None,
                        name=name,
                        level=display_level,
                        status=status.value,
                        is_deviation=is_deviation,
                        planned_start_date=planned_start_date,
                        planned_end_date=planned_end_date,
                        actual_start_date=actual_start_date,
                        actual_end_date=actual_end_date,
                        contractor=contractor,
                        attributes={"path": full_path, "code": code} if code else {"path": full_path},
                    )
                    self.db.add(task)
                    self.db.flush()
                    existing_tasks[full_path] = task
                    update_stats("tasks", "created", display_level)
                
                seen_task_paths.add(full_path)
                task_ancestors[display_level] = task

        # 4. Delete unseen objects and tasks
        for path, obj in existing_objects.items():
            if path not in seen_object_paths:
                stats["objects"]["deleted"] += 1
                self.db.delete(obj)
        
        for path, task in existing_tasks.items():
            if path not in seen_task_paths:
                stats["tasks"]["deleted"] += 1
                self.db.delete(task)

        # Update import record with success
        import_record.status = ImportStatus.COMPLETED
        import_record.completed_at = datetime.utcnow()
        import_record.summary_stats = stats

        self.db.commit()
        return {"import_id": str(import_record.id), **stats}

    def _has_object_changed(self, obj: ProjectObject, new_data: dict) -> bool:
        """Check if object fields have changed."""
        if obj.name != new_data["name"]: return True
        if obj.level != new_data["level"]: return True
        if obj.display_number != new_data["display_number"]: return True
        if obj.status != new_data["status"]: return True
        if obj.is_deviation != new_data["is_deviation"]: return True
        if obj.contract_end_date != new_data["contract_end_date"]: return True
        if obj.actual_end_date != new_data["actual_end_date"]: return True
        if obj.lead_lag_days != new_data["lead_lag_days"]: return True
        if obj.parent_id != new_data["parent_id"]: return True
        
        curr_attrs = obj.attributes or {}
        new_attrs = new_data["attributes"]
        for key in ["code", "contract_start_date", "actual_start_date"]:
            if curr_attrs.get(key) != new_attrs.get(key):
                return True
                
        return False

    def _has_task_changed(self, task: ProjectTask, new_data: dict) -> bool:
        """Check if task fields have changed."""
        if task.name != new_data["name"]: return True
        if task.level != new_data["level"]: return True
        if task.status != new_data["status"]: return True
        if task.is_deviation != new_data["is_deviation"]: return True
        if task.planned_start_date != new_data["planned_start_date"]: return True
        if task.planned_end_date != new_data["planned_end_date"]: return True
        if task.actual_start_date != new_data["actual_start_date"]: return True
        if task.actual_end_date != new_data["actual_end_date"]: return True
        if task.contractor != new_data["contractor"]: return True
        if task.parent_task_id != new_data["parent_task_id"]: return True
        
        curr_attrs = task.attributes or {}
        new_attrs = new_data["attributes"]
        if curr_attrs.get("code") != new_attrs.get("code"):
            return True
            
        return False

    def _load_existing_objects(self) -> Dict[str, ProjectObject]:
        stmt = select(ProjectObject)
        result = self.db.execute(stmt)
        return {obj.path: obj for obj in result.scalars().all()}

    def _load_existing_tasks(self) -> Dict[str, ProjectTask]:
        stmt = select(ProjectTask)
        result = self.db.execute(stmt)
        tasks = {}
        for task in result.scalars().all():
            path = task.attributes.get("path") if task.attributes else None
            if path:
                tasks[path] = task
        return tasks

    def _get_cell_val(self, cell) -> Optional[str]:
        """Get cell value as string, preserving leading spaces."""
        if cell is None:
            return None
        val = cell.value
        if val is None:
            return None
        if isinstance(val, str):
            # Don't strip - we need leading spaces for level detection
            return val
        return str(val)

    def _parse_date_with_actual(self, val: Any) -> Tuple[Optional[date], bool]:
        """
        Parse date and detect 'A' marker (actual/completed marker from Primavera).
        
        Returns: (date, has_actual_marker)
        - has_actual_marker=True means work for this date is actually done
        """
        if val is None:
            return (None, False)
        
        has_actual = False
        
        if isinstance(val, str):
            val = val.strip()
            if not val:
                return (None, False)
            
            # Check for 'A' marker (actual) - can be Latin 'A' or Cyrillic 'А'
            if val.endswith(' A') or val.endswith(' А') or val.endswith('A') or val.endswith('А'):
                has_actual = True
            
            # Strip 'A' (actual marker) and '*' suffixes
            val = val.rstrip('AА* ').strip()
            
            if not val:
                return (None, False)
            
            # Try common date formats
            for fmt in ["%d.%m.%Y", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d", "%d/%m/%Y", "%Y/%m/%d"]:
                try:
                    dt = datetime.strptime(val, fmt)
                    return (dt.date(), has_actual)
                except ValueError:
                    continue
            
            return (None, False)
            
        elif isinstance(val, datetime):
            return (val.date(), has_actual)
        elif isinstance(val, date):
            return (val, has_actual)
        else:
            return (None, False)

    def _determine_status(
        self, 
        start_has_actual: bool, 
        end_has_actual: bool,
        start_date: Optional[date],
        end_date: Optional[date],
        planned_start_date: Optional[date],
        planned_end_date: Optional[date]
    ) -> Tuple[ObjectStatus, bool]:
        """
        Determine status and deviation flag based on 'A' markers and dates.
        
        Logic (priority order):
        1. end_has_actual (A marker) → COMPLETED (no deviation check - forgive past)
        2. start_has_actual (A marker) → IN_PROGRESS + check deviation by END dates
        3. start_date exists (no A) → NOT_STARTED + check deviation by START dates
        4. No start date data → INSUFFICIENT_DATA
        
        Deviation check for IN_PROGRESS (by end dates):
        - end_date > planned_end_date → deviation
        - end_date > today → deviation
        
        Deviation check for NOT_STARTED (by start dates):
        - start_date > planned_start_date → deviation
        - start_date > today → deviation
        
        Returns: (ObjectStatus, is_deviation)
        """
        today = date.today()
        
        # 1. COMPLETED: work is actually finished (has 'A' in end date)
        # No deviation check - we forgive past delays for completed work
        if end_has_actual:
            return (ObjectStatus.COMPLETED, False)
        
        # 2. IN_PROGRESS: work started (has 'A' in start date)
        if start_has_actual:
            is_deviation = False
            # Check deviation by END dates
            if planned_end_date and end_date:
                if end_date > planned_end_date:
                    is_deviation = True
                elif end_date > today:
                    is_deviation = True
            return (ObjectStatus.IN_PROGRESS, is_deviation)
        
        # 3. NOT_STARTED: has start date but no 'A' marker
        if start_date:
            is_deviation = False
            # Check deviation by START dates
            if planned_start_date:
                if start_date > planned_start_date:
                    is_deviation = True
                elif start_date > today:
                    is_deviation = True
            return (ObjectStatus.NOT_STARTED, is_deviation)
        
        # 4. INSUFFICIENT_DATA: no start date data at all
        return (ObjectStatus.INSUFFICIENT_DATA, False)
