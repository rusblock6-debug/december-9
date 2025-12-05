from fastapi import APIRouter, Depends
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import ProjectObject, ProjectTask

router = APIRouter()

@router.get("/stats")
def get_system_stats(db: Session = Depends(get_db)) -> dict:
    """Get current counts of objects and tasks by level."""
    
    # Objects by level
    obj_query = select(ProjectObject.level, func.count(ProjectObject.id)).group_by(ProjectObject.level)
    obj_stats = db.execute(obj_query).all()
    
    # Tasks by level
    task_query = select(ProjectTask.level, func.count(ProjectTask.id)).group_by(ProjectTask.level)
    task_stats = db.execute(task_query).all()
    
    return {
        "objects": {str(level): count for level, count in obj_stats},
        "tasks": {str(level): count for level, count in task_stats}
    }

@router.post("/reset-data", status_code=204)
def reset_data(db: Session = Depends(get_db)) -> None:
    """
    Hard reset: Delete all objects, tasks, history and geometries.
    Leaves surfaces and other configuration intact.
    """
    # Using CASCADE to clean up dependent tables
    db.execute(text("TRUNCATE TABLE objects, tasks, object_history, object_geometries CASCADE"))
    db.commit()

