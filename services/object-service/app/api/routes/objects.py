"""Object-related API routes."""

from __future__ import annotations

from datetime import datetime
from typing import Any
import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, File, UploadFile, Header
from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session, selectinload

from fastapi.responses import FileResponse

from app.api.dependencies import get_object_service
from app.core.config import get_settings
from app.db import get_db
from app.models import DashboardSurface, ObjectGeometry, ObjectHistory, ProjectObject, ProjectTask
from app.models.import_history import ImportHistory, ImportChangeLog
from app.models.enums import ObjectStatus, ImportStatus
from app.schemas import (
    DashboardSurfaceCreate,
    DashboardSurfaceUpdate,
    DashboardSurfaceRead,
    ObjectGeometryCreate,
    ObjectGeometryRead,
    ProjectObjectCreate,
    ProjectObjectRead,
    ImportConfig,
    AnalysisResult,
    ProjectObjectUpdate,
    ObjectHistoryRead,
    ProjectTaskRead,
)
from app.schemas.import_history import (
    ImportHistoryRead,
    ImportChangeLogRead,
    ImportHistoryList,
)
from app.services import ObjectService
from app.services.import_service import ImportService

router = APIRouter()

settings = get_settings()
UPLOAD_DIR = Path(settings.map_upload_dir)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_CONTENT_TYPES = {
    "image/svg+xml": "svg",
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
}


@router.get("/objects/tree")
def read_tree(
    levels: str | None = None,
    parent_id: str | None = None,
    db: Session = Depends(get_db)
) -> list[dict]:
    """
    Get object tree. Optionally filter by levels and/or parent for better performance.
    levels: comma-separated list of levels to include (e.g. "0,1,2")
    parent_id: if provided, returns only direct children of this parent object
    """
    # If parent_id is specified, get direct children of that parent
    if parent_id:
        parent_uuid = uuid.UUID(parent_id)
        statement = select(ProjectObject).where(
            ProjectObject.parent_id == parent_uuid
        ).options(
            selectinload(ProjectObject.geometries)
        ).order_by(ProjectObject.sort_index)
        objects = db.execute(statement).scalars().unique().all()
        return [_object_to_dict(obj) for obj in objects]
    
    # If specific levels requested, use optimized query (flat list, no children)
    if levels:
        target_levels = [int(lvl.strip()) for lvl in levels.split(',') if lvl.strip().isdigit()]
        if target_levels:
            # Only load objects at specified levels with their geometries
            statement = select(ProjectObject).where(
                ProjectObject.level.in_(target_levels)
            ).options(
                selectinload(ProjectObject.geometries)
            ).order_by(ProjectObject.sort_index)
            objects = db.execute(statement).scalars().unique().all()
            # Return flat list without triggering children lazy load
            return [_object_to_dict(obj) for obj in objects]
    
    # Default: load full tree (legacy behavior) - limited depth
    statement = select(ProjectObject).options(
        selectinload(ProjectObject.geometries),
        selectinload(ProjectObject.children).selectinload(ProjectObject.geometries),
        selectinload(ProjectObject.children).selectinload(ProjectObject.children).selectinload(ProjectObject.geometries),
    )
    objects = db.execute(statement).scalars().unique().all()
    tree = build_tree(objects)
    return [ProjectObjectRead.model_validate(node).model_dump() for node in tree]


def _object_to_dict(obj: ProjectObject) -> dict:
    """Convert object to dict without loading children (for filtered queries)."""
    return {
        "id": str(obj.id),
        "parent_id": str(obj.parent_id) if obj.parent_id else None,
        "path": obj.path,
        "name": obj.name,
        "level": obj.level,
        "sort_index": obj.sort_index,
        "status": obj.status.value if obj.status else None,
        "blocker": obj.blocker,
        "contract_end_date": obj.contract_end_date.isoformat() if obj.contract_end_date else None,
        "actual_end_date": obj.actual_end_date.isoformat() if obj.actual_end_date else None,
        "lead_lag_days": obj.lead_lag_days,
        "completion_percentage": float(obj.completion_percentage) if obj.completion_percentage else 0,
        "documentation_status": obj.documentation_status,
        "documentation_payload": obj.documentation_payload,
        "display_number": obj.display_number,
        "attributes": obj.attributes,
        "created_at": obj.created_at.isoformat() if obj.created_at else None,
        "updated_at": obj.updated_at.isoformat() if obj.updated_at else None,
        "geometries": [
            {
                "id": g.id,
                "object_id": str(g.object_id),
                "surface_id": str(g.surface_id),
                "geometry": g.geometry,
                "hotspot_metadata": g.hotspot_metadata,
                "display_order": g.display_order,
            }
            for g in (obj.geometries or [])
        ],
        "children": [],  # Empty - frontend will build tree from flat list
    }


@router.get("/objects/{object_id}")
def read_object(object_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    statement = (
        select(ProjectObject)
        .where(ProjectObject.id == object_id)
        .options(
            selectinload(ProjectObject.children),
            selectinload(ProjectObject.geometries),
        )
    )
    project_object = db.execute(statement).scalar_one_or_none()
    if project_object is None:
        raise HTTPException(status_code=404, detail="Object not found")

    history_stmt = (
        select(ObjectHistory)
        .where(ObjectHistory.object_id == object_id)
        .order_by(ObjectHistory.created_at.desc())
    )
    history = db.execute(history_stmt).scalars().all()

    geometries = project_object.geometries or []

    return {
        **ProjectObjectRead.model_validate(project_object).model_dump(),
        "history": [ObjectHistoryRead.model_validate(entry).model_dump() for entry in history],
        "geometries": [ObjectGeometryRead.model_validate(geometry).model_dump() for geometry in geometries],
    }


@router.patch("/objects/{object_id}", response_model=ProjectObjectRead)
async def update_object(
    object_id: str,
    payload: ProjectObjectUpdate,
    service: ObjectService = Depends(get_object_service),
    db: Session = Depends(get_db),
) -> ProjectObjectRead:
    project_object = await service.update_object(object_id, payload)
    db.commit()
    db.refresh(project_object)
    return ProjectObjectRead.model_validate(project_object)


@router.post("/objects", response_model=ProjectObjectRead, status_code=201)
async def create_object(
    payload: ProjectObjectCreate,
    service: ObjectService = Depends(get_object_service),
    db: Session = Depends(get_db),
) -> ProjectObjectRead:
    project_object = await service.create_object(payload)
    db.commit()
    db.refresh(project_object)
    return ProjectObjectRead.model_validate(project_object)


@router.delete("/objects/{object_id}", status_code=204)
async def delete_object(
    object_id: str,
    service: ObjectService = Depends(get_object_service),
    db: Session = Depends(get_db),
) -> None:
    await service.delete_object(uuid.UUID(object_id))
    db.commit()


@router.post("/schedule/upload")
def upload_schedule_file(
    file: UploadFile = File(...)
) -> dict[str, str]:
    """Upload file to temporary storage and return ID."""
    file_id = str(uuid.uuid4())
    # Use a directory inside /app to ensure write permissions in container
    temp_dir = Path("/app/temp_uploads")
    temp_dir.mkdir(parents=True, exist_ok=True)
    
    file_path = temp_dir / f"{file_id}.xlsx"
    
    with file_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    return {"file_id": file_id, "filename": file.filename}


@router.get("/schedule/{file_id}/analyze", response_model=AnalysisResult)
def analyze_uploaded_schedule(
    file_id: str,
    db: Session = Depends(get_db),
) -> AnalysisResult:
    """Analyze previously uploaded file."""
    file_path = Path(f"/app/temp_uploads/{file_id}.xlsx")
    if not file_path.exists():
         raise HTTPException(status_code=404, detail="File not found or expired")
         
    # Open in binary mode
    with file_path.open("rb") as f:
        service = ImportService(db)
        # We need to pass the file object, openpyxl will read from it
        result = service.analyze_schedule(f)
    return result


@router.post("/schedule/{file_id}/import")
def import_uploaded_schedule(
    file_id: str,
    config: ImportConfig | None = None,
    filename: str | None = None,
    db: Session = Depends(get_db),
    x_user_email: str | None = Header(None),
) -> dict[str, Any]:
    """Import previously uploaded file. Config is optional (no color rules needed anymore)."""
    file_path = Path(f"/app/temp_uploads/{file_id}.xlsx")
    if not file_path.exists():
         raise HTTPException(status_code=404, detail="File not found or expired")
    
    # Use provided filename or derive from file_id
    import_filename = filename or f"{file_id}.xlsx"
         
    with file_path.open("rb") as f:
        service = ImportService(db)
        stats = service.import_schedule(
            f, 
            config=config,
            filename=import_filename,
            user_email=x_user_email
        )
    
    return stats


# ─────────────────────────────────────────────────────────────────────────────
# Import History Endpoints
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/imports/latest", response_model=ImportHistoryRead | None)
def get_latest_import(db: Session = Depends(get_db)) -> ImportHistoryRead | None:
    """Get the most recent successful import."""
    stmt = (
        select(ImportHistory)
        .where(ImportHistory.status == ImportStatus.COMPLETED)
        .order_by(ImportHistory.completed_at.desc())
        .limit(1)
    )
    import_record = db.scalars(stmt).first()
    if not import_record:
        return None
    return ImportHistoryRead.model_validate(import_record)


@router.get("/imports/history", response_model=ImportHistoryList)
def get_import_history(
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_db),
) -> ImportHistoryList:
    """Get paginated import history."""
    # Count total
    count_stmt = select(ImportHistory)
    total = len(db.scalars(count_stmt).all())
    
    # Get page
    stmt = (
        select(ImportHistory)
        .order_by(ImportHistory.started_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    imports = db.scalars(stmt).all()
    
    return ImportHistoryList(
        items=[ImportHistoryRead.model_validate(i) for i in imports],
        total=total,
        page=page,
        page_size=page_size
    )


@router.get("/imports/{import_id}", response_model=ImportHistoryRead)
def get_import_by_id(import_id: str, db: Session = Depends(get_db)) -> ImportHistoryRead:
    """Get a specific import by ID."""
    import_uuid = uuid.UUID(import_id)
    import_record = db.get(ImportHistory, import_uuid)
    if not import_record:
        raise HTTPException(status_code=404, detail="Import not found")
    return ImportHistoryRead.model_validate(import_record)


@router.get("/imports/{import_id}/changes", response_model=list[ImportChangeLogRead])
def get_import_changes(
    import_id: str,
    entity_type: str | None = None,
    change_type: str | None = None,
    db: Session = Depends(get_db),
) -> list[ImportChangeLogRead]:
    """Get detailed changes for a specific import."""
    import_uuid = uuid.UUID(import_id)
    
    stmt = select(ImportChangeLog).where(ImportChangeLog.import_id == import_uuid)
    
    if entity_type:
        stmt = stmt.where(ImportChangeLog.entity_type == entity_type)
    if change_type:
        stmt = stmt.where(ImportChangeLog.change_type == change_type)
    
    stmt = stmt.order_by(ImportChangeLog.created_at)
    changes = db.scalars(stmt).all()
    
    return [ImportChangeLogRead.model_validate(c) for c in changes]


@router.get("/objects/{object_id}/tasks", response_model=list[ProjectTaskRead])
def read_object_tasks(object_id: str, db: Session = Depends(get_db)) -> list[ProjectTaskRead]:
    """Get tasks for a specific object, including their hierarchy."""
    object_uuid = uuid.UUID(object_id)
    
    all_tasks_stmt = (
        select(ProjectTask)
        .where(ProjectTask.project_object_id == object_uuid)
        .order_by(ProjectTask.created_at)
    )
    all_tasks = db.scalars(all_tasks_stmt).all()
    
    # Assemble tree
    task_map = {t.id: ProjectTaskRead.model_validate(t) for t in all_tasks}
    roots = []
    
    for t in all_tasks:
        t_read = task_map[t.id]
        if t.parent_task_id and t.parent_task_id in task_map:
            parent = task_map[t.parent_task_id]
            if parent.subtasks is None:
                parent.subtasks = []
            parent.subtasks.append(t_read)
        else:
            roots.append(t_read)
            
    return roots


@router.get("/tasks/registry")
def read_tasks_registry(
    parent_id: str | None = None,
    sort_by: str = "identifier",
    sort_order: str = "asc",
    db: Session = Depends(get_db)
) -> dict[str, Any]:
    """
    Get registry items (objects or tasks) with aggregated statistics.
    Optimized for performance with server-side sorting.
    
    sort_by: identifier, name, leadLagDays, total, deviation, contractor
    sort_order: asc, desc
    """
    parent_uuid = uuid.UUID(parent_id) if parent_id else None
    
    # 1. Determine View Type and Context
    view_type = "objects"
    if parent_uuid:
        # Check if object has children (use EXISTS for speed)
        has_children = db.scalar(
            select(ProjectObject.id)
            .where(ProjectObject.parent_id == parent_uuid)
            .limit(1)
        ) is not None
        if not has_children:
            view_type = "tasks"

    # 2. Calculate Context Stats (Header Stats) - optimized single query
    stats_query = ""
    stats_params = {}
    
    if parent_uuid:
        stats_query = """
        WITH RECURSIVE subtree AS (
            SELECT id FROM objects WHERE id = :pid
            UNION ALL
            SELECT o.id FROM objects o JOIN subtree s ON o.parent_id = s.id
        )
        SELECT
            COUNT(t.id) as total,
            COUNT(CASE WHEN UPPER(t.status) = 'COMPLETED' THEN 1 END) as completed,
            COUNT(CASE WHEN UPPER(t.status) = 'IN_PROGRESS' THEN 1 END) as in_progress,
            COUNT(CASE WHEN UPPER(t.status) = 'NOT_STARTED' THEN 1 END) as not_started,
            COUNT(CASE WHEN UPPER(t.status) = 'INSUFFICIENT_DATA' THEN 1 END) as insufficient_data,
            COUNT(CASE WHEN t.is_deviation = true THEN 1 END) as deviation
        FROM tasks t
        WHERE t.project_object_id IN (SELECT id FROM subtree)
        """
        stats_params = {"pid": parent_uuid}
    else:
        stats_query = """
        SELECT
            COUNT(id) as total,
            COUNT(CASE WHEN UPPER(status) = 'COMPLETED' THEN 1 END) as completed,
            COUNT(CASE WHEN UPPER(status) = 'IN_PROGRESS' THEN 1 END) as in_progress,
            COUNT(CASE WHEN UPPER(status) = 'NOT_STARTED' THEN 1 END) as not_started,
            COUNT(CASE WHEN UPPER(status) = 'INSUFFICIENT_DATA' THEN 1 END) as insufficient_data,
            COUNT(CASE WHEN is_deviation = true THEN 1 END) as deviation
        FROM tasks
        """
        
    stats_result = db.execute(text(stats_query), stats_params).mappings().one()
    
    total_tasks = stats_result["total"]
    completed_count = stats_result["completed"]
    completed_percentage = round((completed_count / total_tasks * 100) if total_tasks > 0 else 0, 1)
    
    context_stats = {
        "total": total_tasks,
        "completedPercentage": completed_percentage,
        "completed": completed_count,
        "inProgress": stats_result["in_progress"],
        "notStarted": stats_result["not_started"],
        "deviation": stats_result["deviation"],
        "insufficientData": stats_result["insufficient_data"],
    }

    # 3. Fetch Items
    items = []
    
    if view_type == "objects":
        # Fetch child objects (or roots)
        stmt = select(ProjectObject)
        if parent_uuid:
            stmt = stmt.where(ProjectObject.parent_id == parent_uuid)
        else:
            stmt = stmt.where(ProjectObject.parent_id.is_(None))
            
        stmt = stmt.order_by(ProjectObject.sort_index)
        objects = db.scalars(stmt).all()
        
        if objects:
            # Calculate stats for each object - optimized batch query
            obj_ids = [o.id for o in objects]
            
            item_stats_query = """
            WITH RECURSIVE subtree AS (
                SELECT id as root_id, id FROM objects WHERE id = ANY(:ids)
                UNION ALL
                SELECT s.root_id, o.id FROM objects o JOIN subtree s ON o.parent_id = s.id
            )
            SELECT
                s.root_id,
                COUNT(t.id) as total,
                COUNT(CASE WHEN UPPER(t.status) = 'COMPLETED' THEN 1 END) as completed,
                COUNT(CASE WHEN UPPER(t.status) = 'IN_PROGRESS' THEN 1 END) as in_progress,
                COUNT(CASE WHEN UPPER(t.status) = 'NOT_STARTED' THEN 1 END) as not_started,
                COUNT(CASE WHEN UPPER(t.status) = 'INSUFFICIENT_DATA' THEN 1 END) as insufficient_data,
                COUNT(CASE WHEN t.is_deviation = true THEN 1 END) as deviation
            FROM subtree s
            LEFT JOIN tasks t ON t.project_object_id = s.id
            GROUP BY s.root_id
            """
            
            item_stats_raw = db.execute(text(item_stats_query), {"ids": obj_ids}).mappings().all()
            item_stats_map = {row["root_id"]: row for row in item_stats_raw}
            
            for obj in objects:
                s = item_stats_map.get(obj.id, {"total": 0, "completed": 0, "in_progress": 0, "not_started": 0, "deviation": 0, "insufficient_data": 0})
                items.append({
                    "id": str(obj.id),
                    "type": "object",
                    "identifier": obj.attributes.get("code") if obj.attributes else str(obj.display_number or ""),
                    "name": obj.name,
                    "level": obj.level,
                    "status": obj.status.value,
                    "isDeviation": obj.is_deviation,
                    "plannedStartDate": obj.attributes.get("contract_start_date"),
                    "plannedEndDate": obj.contract_end_date.isoformat() if obj.contract_end_date else None,
                    "actualStartDate": obj.attributes.get("actual_start_date"),
                    "actualEndDate": obj.actual_end_date.isoformat() if obj.actual_end_date else None,
                    "leadLagDays": obj.lead_lag_days,
                    "taskCounts": {
                        "total": s["total"],
                        "completed": s["completed"],
                        "inProgress": s["in_progress"],
                        "notStarted": s["not_started"],
                        "deviation": s["deviation"],
                        "insufficientData": s["insufficient_data"],
                    },
                    "children": []
                })
                
    else:
        # View Type = Tasks - fetch tasks for this object
        stmt = select(ProjectTask).where(ProjectTask.project_object_id == parent_uuid).order_by(ProjectTask.created_at)
        tasks = db.scalars(stmt).all()
        
        # Build task tree in memory
        task_ids = {t.id for t in tasks}
        task_children_map = {}
        
        for t in tasks:
            if t.parent_task_id and t.parent_task_id in task_ids:
                if t.parent_task_id not in task_children_map:
                    task_children_map[t.parent_task_id] = []
                task_children_map[t.parent_task_id].append(t)
        
        def serialize_task_node(t: ProjectTask) -> dict:
            children = task_children_map.get(t.id, [])
            lead_lag = None
            if t.actual_end_date and t.planned_end_date:
                lead_lag = (t.actual_end_date - t.planned_end_date).days
            elif t.planned_end_date:
                # Calculate projected delay based on current end date vs planned
                from datetime import date as dt_date
                today = dt_date.today()
                if today > t.planned_end_date and t.status != ObjectStatus.COMPLETED.value:
                    lead_lag = (today - t.planned_end_date).days
            
            return {
                "id": str(t.id),
                "identifier": t.attributes.get("code") if t.attributes else "",
                "name": t.name,
                "type": "task",
                "level": t.level,
                "status": t.status if isinstance(t.status, str) else t.status.value,
                "plannedStartDate": t.planned_start_date.isoformat() if t.planned_start_date else None,
                "plannedEndDate": t.planned_end_date.isoformat() if t.planned_end_date else None,
                "actualStartDate": t.actual_start_date.isoformat() if t.actual_start_date else None,
                "actualEndDate": t.actual_end_date.isoformat() if t.actual_end_date else None,
                "leadLagDays": lead_lag,
                "completionPercentage": float(t.completion_percentage),
                "contractor": t.contractor,
                "taskCounts": None,
                "children": [serialize_task_node(c) for c in children]
            }

        root_tasks = [t for t in tasks if not t.parent_task_id or t.parent_task_id not in task_ids]
        items = [serialize_task_node(t) for t in root_tasks]

    # 4. Apply sorting
    reverse = sort_order == "desc"
    
    def get_sort_key(item):
        if sort_by == "identifier":
            return item.get("identifier") or ""
        elif sort_by == "name":
            return item.get("name") or ""
        elif sort_by == "leadLagDays":
            val = item.get("leadLagDays")
            return val if val is not None else (float('inf') if not reverse else float('-inf'))
        elif sort_by == "total":
            tc = item.get("taskCounts")
            return tc.get("total", 0) if tc else 0
        elif sort_by == "deviation":
            tc = item.get("taskCounts")
            return tc.get("deviation", 0) if tc else 0
        elif sort_by == "contractor":
            return item.get("contractor") or ""
        else:
            return item.get("identifier") or ""
    
    items.sort(key=get_sort_key, reverse=reverse)

    # 5. Breadcrumbs
    breadcrumbs = []
    parent_obj_data = None
    
    if parent_uuid:
        bc_query = """
        WITH RECURSIVE parents AS (
            SELECT id, name, parent_id, attributes, display_number, 0 as depth
            FROM objects
            WHERE id = :pid
            UNION ALL
            SELECT o.id, o.name, o.parent_id, o.attributes, o.display_number, p.depth + 1
            FROM objects o
            JOIN parents p ON o.id = p.parent_id
        )
        SELECT * FROM parents ORDER BY depth DESC
        """
        bc_rows = db.execute(text(bc_query), {"pid": parent_uuid}).mappings().all()
        
        for row in bc_rows:
            identifier = row["attributes"].get("code") if row["attributes"] else str(row["display_number"] or "")
            breadcrumbs.append({
                "id": str(row["id"]),
                "name": row["name"],
                "identifier": identifier
            })
            
            if str(row["id"]) == str(parent_uuid):
                 parent_obj = db.get(ProjectObject, parent_uuid)
                 if parent_obj:
                     parent_obj_data = {
                        "id": str(parent_obj.id),
                        "name": parent_obj.name,
                        "identifier": parent_obj.attributes.get("code") if parent_obj.attributes else str(parent_obj.display_number or ""),
                        "status": parent_obj.status.value,
                        "plannedStartDate": parent_obj.attributes.get("contract_start_date"),
                        "plannedEndDate": parent_obj.contract_end_date.isoformat() if parent_obj.contract_end_date else None,
                        "actualStartDate": parent_obj.attributes.get("actual_start_date"),
                        "actualEndDate": parent_obj.actual_end_date.isoformat() if parent_obj.actual_end_date else None,
                        "leadLagDays": parent_obj.lead_lag_days,
                     }

    return {
        "stats": context_stats,
        "items": items,
        "viewType": view_type,
        "breadcrumbs": breadcrumbs,
        "parentObject": parent_obj_data
    }


@router.get("/tasks/registry/flat")
def read_tasks_registry_flat(
    db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    """
    Get a flat list of ALL objects with their stats and immediate children.
    Used for the Scheme Editor to resolve node data from any level of hierarchy.
    """
    # 1. Load all data
    all_objects = db.execute(select(ProjectObject)).scalars().all()
    all_tasks = db.execute(select(ProjectTask)).scalars().all()
    
    # 2. Indexing
    objects_by_parent: dict[uuid.UUID | None, list[ProjectObject]] = {}
    for obj in all_objects:
        pid = obj.parent_id
        if pid not in objects_by_parent:
            objects_by_parent[pid] = []
        objects_by_parent[pid].append(obj)
        
    tasks_by_object: dict[uuid.UUID, list[ProjectTask]] = {}
    tasks_by_parent_task: dict[uuid.UUID, list[ProjectTask]] = {}
    for task in all_tasks:
        oid = task.project_object_id
        if oid not in tasks_by_object:
            tasks_by_object[oid] = []
        tasks_by_object[oid].append(task)
        
        if task.parent_task_id:
            if task.parent_task_id not in tasks_by_parent_task:
                tasks_by_parent_task[task.parent_task_id] = []
            tasks_by_parent_task[task.parent_task_id].append(task)
            
    # 3. Helpers
    stats_cache: dict[uuid.UUID, dict] = {}
    
    def get_obj_stats(obj_id: uuid.UUID) -> dict:
        if obj_id in stats_cache:
            return stats_cache[obj_id]
            
        own_tasks = tasks_by_object.get(obj_id, [])
        total = len(own_tasks)
        completed = sum(1 for t in own_tasks if t.status == ObjectStatus.COMPLETED)
        in_progress = sum(1 for t in own_tasks if t.status == ObjectStatus.IN_PROGRESS)
        not_started = sum(1 for t in own_tasks if t.status == ObjectStatus.NOT_STARTED)
        insufficient_data = sum(1 for t in own_tasks if t.status == ObjectStatus.INSUFFICIENT_DATA)
        deviation = sum(1 for t in own_tasks if t.is_deviation)  # Count by flag, not status
        
        children = objects_by_parent.get(obj_id, [])
        for child in children:
            c_stats = get_obj_stats(child.id)
            total += c_stats["total"]
            completed += c_stats["completed"]
            in_progress += c_stats["in_progress"]
            not_started += c_stats["not_started"]
            insufficient_data += c_stats["insufficient_data"]
            deviation += c_stats["deviation"]
            
        res = {
            "total": total,
            "completed": completed,
            "in_progress": in_progress,
            "not_started": not_started,
            "insufficient_data": insufficient_data,
            "deviation": deviation,
        }
        stats_cache[obj_id] = res
        return res

    def serialize_task(t: ProjectTask) -> dict:
        subtasks = []
        if t.id in tasks_by_parent_task:
             subtasks = [serialize_task(st) for st in tasks_by_parent_task[t.id]]
        
        return {
            "id": str(t.id),
            "identifier": t.attributes.get("code") if t.attributes else "",
            "name": t.name,
            "type": "task",
            "level": t.level,
            "status": t.status.value,
            "isDeviation": t.is_deviation,
            "completionPercentage": float(t.completion_percentage),
            "taskCounts": None, 
            "children": subtasks,
            "projectObjectId": str(t.project_object_id),
            "parentTaskId": str(t.parent_task_id) if t.parent_task_id else None
        }

    def serialize_object(obj: ProjectObject) -> dict:
        stats = get_obj_stats(obj.id)
        children_data = []
        
        # Include immediate children (objects or tasks)
        child_objs = objects_by_parent.get(obj.id, [])
        if child_objs:
            child_objs.sort(key=lambda x: x.sort_index)
            # We only need basic info for children here, not full recursive
            # But SchemeNode expects children to have status/identifier etc.
            # Let's just do one level deep for children objects (without their children)
            # to keep payload size reasonable.
            for c in child_objs:
                c_stats = get_obj_stats(c.id)
                children_data.append({
                    "id": str(c.id),
                    "name": c.name,
                    "type": "object",
                    "identifier": c.attributes.get("code") if c.attributes else str(c.display_number or ""),
                    "status": c.status.value,
                    "taskCounts": c_stats,
                    "children": [], # Stop recursion here
                    "parentId": str(c.parent_id) if c.parent_id else None
                })
        else:
            # Child Tasks
            child_tasks = tasks_by_object.get(obj.id, [])
            root_tasks = [t for t in child_tasks if not t.parent_task_id]
            root_tasks.sort(key=lambda t: t.created_at or datetime.min)
            children_data = [serialize_task(t) for t in root_tasks]

        return {
            "id": str(obj.id),
            "type": "object",
            "identifier": obj.attributes.get("code") if obj.attributes else str(obj.display_number or ""),
            "name": obj.name,
            "level": obj.level,
            "status": obj.status.value,
            "plannedStartDate": obj.attributes.get("contract_start_date"),
            "plannedEndDate": obj.contract_end_date.isoformat() if obj.contract_end_date else None,
            "actualStartDate": obj.attributes.get("actual_start_date"),
            "actualEndDate": obj.actual_end_date.isoformat() if obj.actual_end_date else None,
            "leadLagDays": obj.lead_lag_days,
            "taskCounts": stats,
            "children": children_data,
            "parentId": str(obj.parent_id) if obj.parent_id else None
        }

    # Serialize ALL objects
    return [serialize_object(obj) for obj in all_objects]


@router.post("/objects/batch")
def read_objects_batch(
    object_ids: list[uuid.UUID],
    db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    """
    Get specific objects with their stats and immediate children.
    Optimized for Scheme Editor to load only relevant nodes.
    """
    if not object_ids:
        return []

    # 1. Fetch only requested objects
    stmt = select(ProjectObject).where(ProjectObject.id.in_(object_ids))
    objects = db.scalars(stmt).all()
    
    if not objects:
        return []

    # 2. Calculate stats for each object (SQL optimization)
    # We need stats for the object itself (recursive sum of all children)
    
    item_stats_query = """
    WITH RECURSIVE subtree AS (
        SELECT id as root_id, id FROM objects WHERE id = ANY(:ids)
        UNION ALL
        SELECT s.root_id, o.id FROM objects o JOIN subtree s ON o.parent_id = s.id
    )
    SELECT
        s.root_id,
        COUNT(t.id) as total,
        COUNT(CASE WHEN UPPER(t.status) = 'COMPLETED' THEN 1 END) as completed,
        COUNT(CASE WHEN UPPER(t.status) = 'IN_PROGRESS' THEN 1 END) as in_progress,
        COUNT(CASE WHEN UPPER(t.status) = 'NOT_STARTED' THEN 1 END) as not_started,
        COUNT(CASE WHEN UPPER(t.status) = 'INSUFFICIENT_DATA' THEN 1 END) as insufficient_data,
        COUNT(CASE WHEN t.is_deviation = true THEN 1 END) as deviation
    FROM subtree s
    JOIN tasks t ON t.project_object_id = s.id
    GROUP BY s.root_id
    """
    
    item_stats_raw = db.execute(text(item_stats_query), {"ids": object_ids}).mappings().all()
    item_stats_map = {row["root_id"]: row for row in item_stats_raw}

    # 3. Fetch immediate children for each object (for tree expansion capability)
    # We only need to know if children exist or basic stats of immediate children
    # But currently SchemeNode might expect full children array. 
    # To avoid N+1, let's fetch all immediate children of requested objects in one go.
    
    children_stmt = select(ProjectObject).where(ProjectObject.parent_id.in_(object_ids)).order_by(ProjectObject.sort_index)
    all_children = db.scalars(children_stmt).all()
    
    children_map: dict[uuid.UUID, list[ProjectObject]] = {}
    children_ids = []
    for child in all_children:
        if child.parent_id not in children_map:
            children_map[child.parent_id] = []
        children_map[child.parent_id].append(child)
        children_ids.append(child.id)
    
    # 3.1 Calculate stats for children too (needed for SchemeNode display)
    children_stats_map: dict[uuid.UUID, dict] = {}
    if children_ids:
        children_stats_query = """
        WITH RECURSIVE subtree AS (
            SELECT id as root_id, id FROM objects WHERE id = ANY(:ids)
            UNION ALL
            SELECT s.root_id, o.id FROM objects o JOIN subtree s ON o.parent_id = s.id
        )
        SELECT
            s.root_id,
            COUNT(t.id) as total,
            COUNT(CASE WHEN UPPER(t.status) = 'COMPLETED' THEN 1 END) as completed,
            COUNT(CASE WHEN UPPER(t.status) = 'IN_PROGRESS' THEN 1 END) as in_progress,
            COUNT(CASE WHEN UPPER(t.status) = 'NOT_STARTED' THEN 1 END) as not_started,
            COUNT(CASE WHEN UPPER(t.status) = 'INSUFFICIENT_DATA' THEN 1 END) as insufficient_data,
            COUNT(CASE WHEN t.is_deviation = true THEN 1 END) as deviation
        FROM subtree s
        JOIN tasks t ON t.project_object_id = s.id
        GROUP BY s.root_id
        """
        children_stats_raw = db.execute(text(children_stats_query), {"ids": children_ids}).mappings().all()
        children_stats_map = {row["root_id"]: row for row in children_stats_raw}
        
    # 4. Fetch tasks for requested objects (only needed if no child objects)
    tasks_stmt = select(ProjectTask).where(ProjectTask.project_object_id.in_(object_ids))
    all_tasks = db.scalars(tasks_stmt).all()
    
    tasks_map: dict[uuid.UUID, list[ProjectTask]] = {}
    for t in all_tasks:
        if t.project_object_id not in tasks_map:
            tasks_map[t.project_object_id] = []
        tasks_map[t.project_object_id].append(t)
    
    # Let's iterate and build result
    result = []
    
    for obj in objects:
        s = item_stats_map.get(obj.id, {"total": 0, "completed": 0, "in_progress": 0, "not_started": 0, "deviation": 0, "insufficient_data": 0})
        
        # Map children
        children_data = []
        if obj.id in children_map:
            for child in children_map[obj.id]:
                child_stats = children_stats_map.get(child.id)
                child_task_counts = None
                if child_stats:
                    child_task_counts = {
                        "total": child_stats["total"],
                        "completed": child_stats["completed"],
                        "inProgress": child_stats["in_progress"],
                        "notStarted": child_stats["not_started"],
                        "deviation": child_stats["deviation"],
                        "insufficientData": child_stats["insufficient_data"],
                    }
                children_data.append({
                    "id": str(child.id),
                    "name": child.name,
                    "type": "object",
                    "identifier": child.attributes.get("code") if child.attributes else str(child.display_number or ""),
                    "status": child.status.value,
                    "isDeviation": child.is_deviation,
                    "taskCounts": child_task_counts,
                    "children": [],
                    "parentId": str(child.parent_id) if child.parent_id else None
                })
        elif obj.id in tasks_map:
            # Map tasks if no child objects
            root_tasks = [t for t in tasks_map[obj.id] if not t.parent_task_id]
            root_tasks.sort(key=lambda t: t.created_at or datetime.min)
            for t in root_tasks:
                children_data.append({
                    "id": str(t.id),
                    "identifier": t.attributes.get("code") if t.attributes else "",
                    "name": t.name,
                    "type": "task",
                    "level": t.level,
                    "status": t.status.value,
                    "completionPercentage": float(t.completion_percentage),
                    "taskCounts": None, 
                    "children": [], # TODO: subtasks if needed
                    "projectObjectId": str(t.project_object_id),
                    "parentTaskId": None
                })

        result.append({
            "id": str(obj.id),
            "type": "object",
            "identifier": obj.attributes.get("code") if obj.attributes else str(obj.display_number or ""),
            "name": obj.name,
            "level": obj.level,
            "status": obj.status.value,
            "isDeviation": obj.is_deviation,
            "plannedStartDate": obj.attributes.get("contract_start_date"),
            "plannedEndDate": obj.contract_end_date.isoformat() if obj.contract_end_date else None,
            "actualStartDate": obj.attributes.get("actual_start_date"),
            "actualEndDate": obj.actual_end_date.isoformat() if obj.actual_end_date else None,
            "leadLagDays": obj.lead_lag_days,
            "taskCounts": {
                "total": s["total"],
                "completed": s["completed"],
                "inProgress": s["in_progress"],
                "notStarted": s["not_started"],
                "deviation": s["deviation"],
                "insufficientData": s["insufficient_data"],
            },
            "children": children_data,
            "parentId": str(obj.parent_id) if obj.parent_id else None
        })
            
    return result


@router.get("/maps/levels", response_model=list[DashboardSurfaceRead])
def read_surfaces(db: Session = Depends(get_db)) -> list[DashboardSurfaceRead]:
    surfaces = db.execute(select(DashboardSurface)).scalars().all()
    return [DashboardSurfaceRead.model_validate(surface) for surface in surfaces]


@router.post("/maps", response_model=DashboardSurfaceRead, status_code=201)
def create_surface(
    payload: DashboardSurfaceCreate,
    db: Session = Depends(get_db),
) -> DashboardSurfaceRead:
    surface = DashboardSurface(
        id=uuid.uuid4(),
        level=payload.level,
        name=payload.name,
        asset_type=payload.asset_type,
        asset_uri=payload.asset_uri,
        thumbnail_uri=payload.thumbnail_uri,
        width=payload.width,
        height=payload.height,
        attributes=payload.attributes,
    )
    db.add(surface)
    db.commit()
    db.refresh(surface)
    return DashboardSurfaceRead.model_validate(surface)


@router.patch("/maps/{surface_id}", response_model=DashboardSurfaceRead)
def update_surface(
    surface_id: uuid.UUID,
    payload: DashboardSurfaceUpdate,
    db: Session = Depends(get_db),
) -> DashboardSurfaceRead:
    surface = db.get(DashboardSurface, surface_id)
    if surface is None:
        raise HTTPException(status_code=404, detail="Surface not found")

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(surface, field, value)

    db.commit()
    db.refresh(surface)
    return DashboardSurfaceRead.model_validate(surface)


@router.delete("/maps/{surface_id}", status_code=204)
def delete_surface(
    surface_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> None:
    surface = db.get(DashboardSurface, surface_id)
    if surface is None:
        raise HTTPException(status_code=404, detail="Surface not found")
    
    db.delete(surface)
    db.commit()


@router.get("/maps/{surface_id}/geometries", response_model=list[ObjectGeometryRead])
def get_surface_geometries(
    surface_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> list[ObjectGeometryRead]:
    """Get all geometries for a specific surface."""
    geometries = db.scalars(
        select(ObjectGeometry)
        .where(ObjectGeometry.surface_id == surface_id)
        .order_by(ObjectGeometry.display_order)
    ).all()
    return [ObjectGeometryRead.model_validate(geom) for geom in geometries]


@router.post("/maps/upload")
def upload_map_asset(file: UploadFile = File(...)) -> dict[str, str]:
    content_type = file.content_type or ""
    extension = ALLOWED_CONTENT_TYPES.get(content_type)
    if extension is None:
        raise HTTPException(status_code=400, detail="Unsupported file type")

    filename = f"{uuid.uuid4().hex}.{extension}"
    destination = UPLOAD_DIR / filename
    destination.parent.mkdir(parents=True, exist_ok=True)

    with destination.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    file.file.close()

    return {
        "filename": filename,
        "asset_uri": f"/api/maps/assets/{filename}",
        "content_type": content_type,
        "asset_type": "svg" if extension == "svg" else "raster",
    }


@router.get("/maps/assets/{filename}")
def get_map_asset(filename: str) -> FileResponse:
    try:
        file_path = (UPLOAD_DIR / filename).resolve()
        file_path.relative_to(UPLOAD_DIR)
    except ValueError as exc:  # pragma: no cover - security guard
        raise HTTPException(status_code=404, detail="File not found") from exc

    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(status_code=404, detail="File not found")

    return FileResponse(file_path)


@router.get("/dashboards/metrics")
def dashboard_metrics(
    parent_id: str | None = None,
    db: Session = Depends(get_db)
) -> dict[str, int]:
    """
    Get dashboard metrics. 
    If parent_id is provided, calculates metrics only for descendants of that object.
    """
    if parent_id:
        # Use recursive CTE to get all descendants of the parent object
        parent_uuid = uuid.UUID(parent_id)
        result = db.execute(text("""
            WITH RECURSIVE descendants AS (
                -- Start with immediate children of the parent
                SELECT id, parent_id
                FROM objects
                WHERE parent_id = :parent_id
                
                UNION ALL
                
                -- Recursively get all descendants
                SELECT o.id, o.parent_id
                FROM objects o
                INNER JOIN descendants d ON o.parent_id = d.id
            )
            SELECT 
                COUNT(*) as total,
                COUNT(CASE WHEN UPPER(o.status) = 'COMPLETED' THEN 1 END) as completed,
                COUNT(CASE WHEN UPPER(o.status) = 'IN_PROGRESS' THEN 1 END) as in_progress,
                COUNT(CASE WHEN UPPER(o.status) = 'NOT_STARTED' THEN 1 END) as not_started,
                COUNT(CASE WHEN UPPER(o.status) = 'INSUFFICIENT_DATA' THEN 1 END) as insufficient_data,
                COUNT(CASE WHEN o.is_deviation = true THEN 1 END) as deviation,
                COUNT(CASE WHEN o.lead_lag_days <= 0 OR o.lead_lag_days IS NULL THEN 1 END) as on_schedule
            FROM objects o
            INNER JOIN descendants d ON o.id = d.id
        """), {"parent_id": parent_uuid}).mappings().one()
    else:
        # Original query - all objects
        result = db.execute(text("""
            SELECT 
                COUNT(*) as total,
                COUNT(CASE WHEN UPPER(status) = 'COMPLETED' THEN 1 END) as completed,
                COUNT(CASE WHEN UPPER(status) = 'IN_PROGRESS' THEN 1 END) as in_progress,
                COUNT(CASE WHEN UPPER(status) = 'NOT_STARTED' THEN 1 END) as not_started,
                COUNT(CASE WHEN UPPER(status) = 'INSUFFICIENT_DATA' THEN 1 END) as insufficient_data,
                COUNT(CASE WHEN is_deviation = true THEN 1 END) as deviation,
                COUNT(CASE WHEN lead_lag_days <= 0 OR lead_lag_days IS NULL THEN 1 END) as on_schedule
            FROM objects
        """)).mappings().one()
    
    in_progress = result["in_progress"] or 0
    completed = result["completed"] or 0
    
    return {
        "total": result["total"] or 0,
        "completed": completed,
        "inProgress": in_progress,
        "notStarted": result["not_started"] or 0,
        "deviation": result["deviation"] or 0,
        "insufficientData": result["insufficient_data"] or 0,
        "onSchedule": result["on_schedule"] or 0,
        # constructionStarted = все что уже стартовало (in_progress + completed)
        "constructionStarted": in_progress + completed,
        # underConstruction = активно в работе
        "underConstruction": in_progress,
    }


@router.post("/objects/reorder", status_code=200)
def reorder_objects(
    updates: list[dict],
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Batch update sort_index for objects."""
    for update in updates:
        object_id = uuid.UUID(update["id"])
        new_index = update["sortIndex"]
        
        project_object = db.scalar(select(ProjectObject).where(ProjectObject.id == object_id))
        if project_object:
            project_object.sort_index = new_index
    
    db.commit()
    return {"message": f"Updated {len(updates)} objects"}


@router.post("/objects/{object_id}/geometries", response_model=list[ObjectGeometryRead], status_code=201)
def create_object_geometries(
    object_id: str,
    geometries: list[ObjectGeometryCreate],
    surface_id: str | None = None,
    db: Session = Depends(get_db),
) -> list[ObjectGeometryRead]:
    """Create or replace geometries for an object on specific surfaces.
    
    Args:
        surface_id: Optional surface ID to clear geometries from (used when deleting all geometries)
    """
    # Verify object exists
    object_uuid = uuid.UUID(object_id)
    project_object = db.scalar(select(ProjectObject).where(ProjectObject.id == object_uuid))
    if not project_object:
        raise HTTPException(status_code=404, detail="Object not found")
    
    # Get unique surface IDs from the incoming geometries
    surface_ids = set(geom_data.surface_id for geom_data in geometries)
    
    # If surface_id is provided and geometries is empty, we're clearing all geometries for that surface
    if surface_id and not surface_ids:
        surface_ids.add(uuid.UUID(surface_id))
    
    # Only delete existing geometries for the surfaces that are being updated
    # This preserves geometries on other surfaces
    if surface_ids:
        db.execute(
            delete(ObjectGeometry).where(
                ObjectGeometry.object_id == object_uuid,
                ObjectGeometry.surface_id.in_(surface_ids)
            )
        )
    
    # Create new geometries
    new_geometries = []
    for geom_data in geometries:
        geom = ObjectGeometry(
            object_id=geom_data.object_id,
            surface_id=geom_data.surface_id,
            geometry=geom_data.geometry,
            hotspot_metadata=geom_data.hotspot_metadata,
            display_order=geom_data.display_order,
        )
        db.add(geom)
        new_geometries.append(geom)
    
    db.commit()
    for geom in new_geometries:
        db.refresh(geom)
    
    return [ObjectGeometryRead.model_validate(geom) for geom in new_geometries]


@router.get("/objects/{object_id}/geometries", response_model=list[ObjectGeometryRead])
def get_object_geometries(
    object_id: str,
    db: Session = Depends(get_db),
) -> list[ObjectGeometryRead]:
    """Get all geometries for an object."""
    object_uuid = uuid.UUID(object_id)
    geometries = db.scalars(
        select(ObjectGeometry)
        .where(ObjectGeometry.object_id == object_uuid)
        .order_by(ObjectGeometry.display_order)
    ).all()
    return [ObjectGeometryRead.model_validate(geom) for geom in geometries]


def build_tree(objects: list[ProjectObject]) -> list[ProjectObject]:
    roots: list[ProjectObject] = []
    for obj in objects:
        if obj.parent is None and obj.parent_id is None:
            roots.append(obj)
    return roots
