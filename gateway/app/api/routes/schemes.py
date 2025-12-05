from uuid import UUID
from fastapi import APIRouter, HTTPException
from app.services.http_client import get_client, object_service

router = APIRouter()

# Legacy object-bound scheme routes
@router.get("/api/schemes/{object_id}")
async def get_scheme(object_id: UUID):
    """Get scheme for an object (legacy)."""
    client = await get_client()
    response = await client.get(object_service(f"/schemes/{object_id}"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()

@router.post("/api/schemes/{object_id}")
async def save_scheme(object_id: UUID, payload: dict):
    """Save scheme for an object (legacy)."""
    client = await get_client()
    response = await client.post(object_service(f"/schemes/{object_id}"), json=payload)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


# New independent scheme routes
@router.get("/api/schemes-v2")
async def list_schemes():
    """List all independent schemes."""
    client = await get_client()
    response = await client.get(object_service("/schemes/"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()

@router.post("/api/schemes-v2")
async def create_scheme(payload: dict):
    """Create a new independent scheme."""
    client = await get_client()
    response = await client.post(object_service("/schemes/"), json=payload)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()

@router.get("/api/schemes-v2/{scheme_id}")
async def get_scheme_by_id(scheme_id: UUID):
    """Get a specific scheme by ID."""
    client = await get_client()
    response = await client.get(object_service(f"/schemes/by-id/{scheme_id}"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()

@router.patch("/api/schemes-v2/{scheme_id}")
async def update_scheme(scheme_id: UUID, payload: dict):
    """Update an existing scheme."""
    client = await get_client()
    response = await client.patch(object_service(f"/schemes/by-id/{scheme_id}"), json=payload)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()

@router.delete("/api/schemes-v2/{scheme_id}")
async def delete_scheme(scheme_id: UUID):
    """Delete a scheme."""
    client = await get_client()
    response = await client.delete(object_service(f"/schemes/by-id/{scheme_id}"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return None

