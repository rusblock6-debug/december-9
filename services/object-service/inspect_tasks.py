import uuid
import asyncio
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models.task import ProjectTask

async def inspect_tasks():
    db = SessionLocal()
    try:
        object_id = uuid.UUID("7489f249-343c-4557-b294-c6502bcc1513")
        stmt = select(ProjectTask).where(ProjectTask.project_object_id == object_id)
        tasks = db.scalars(stmt).all()
        
        print(f"Found {len(tasks)} tasks for object {object_id}")
        
        for t in tasks:
            print(f"Task: {t.name} (ID: {t.id})")
            print(f"  Parent Task ID: {t.parent_task_id}")
            print(f"  Project Object ID: {t.project_object_id}")
            print("-" * 20)
            
    finally:
        db.close()

if __name__ == "__main__":
    asyncio.run(inspect_tasks())




