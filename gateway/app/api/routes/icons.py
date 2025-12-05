from fastapi import APIRouter, UploadFile, File, HTTPException
from app.services.http_client import get_client, object_service
import httpx

router = APIRouter()

@router.post("/api/icons/upload")
async def upload_icon(file: UploadFile = File(...)):
    client = await get_client()
    
    # We need to read the file content and send it
    files = {'file': (file.filename, await file.read(), file.content_type)}
    
    try:
        # Using internal client but we need to construct the full URL manually for file upload
        # because httpx client wrapper might have specific json handling
        url = object_service("/icons/upload")
        response = await client.post(url, files=files)
        
        if response.status_code >= 400:
             raise HTTPException(status_code=response.status_code, detail=response.text)
        return response.json()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/api/icons")
async def list_icons():
    client = await get_client()
    response = await client.get(object_service("/icons"))
    if response.status_code >= 400:
         raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()






