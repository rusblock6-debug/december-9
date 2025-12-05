import os
import uuid
import shutil
from typing import List
from fastapi import APIRouter, UploadFile, File, HTTPException

router = APIRouter()

ICONS_DIR = "app/static/icons"
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".svg", ".webp"}

@router.post("/upload")
async def upload_icon(file: UploadFile = File(...)):
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="File type not allowed")
    
    # Generate unique filename to avoid collisions
    filename = f"{uuid.uuid4()}{ext}"
    file_path = os.path.join(ICONS_DIR, filename)
    
    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Could not save file: {str(e)}")
        
    return {
        "filename": filename,
        "url": f"/static/icons/{filename}",
        "original_name": file.filename
    }

@router.get("")
async def list_icons():
    try:
        files = []
        if os.path.exists(ICONS_DIR):
            for f in os.listdir(ICONS_DIR):
                if os.path.splitext(f)[1].lower() in ALLOWED_EXTENSIONS:
                    files.append({
                        "filename": f,
                        "url": f"/static/icons/{f}"
                    })
        return files
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))






