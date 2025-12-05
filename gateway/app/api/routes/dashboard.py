from __future__ import annotations

from fastapi import APIRouter, HTTPException, UploadFile, File
from fastapi.responses import StreamingResponse

from app.services.http_client import get_client, object_service

router = APIRouter(prefix="/api")


@router.get("/objects/tree")
async def get_object_tree(
    levels: str | None = None,
    parent_id: str | None = None
) -> list[dict]:
    client = await get_client()
    params = {}
    if levels:
        params["levels"] = levels
    if parent_id:
        params["parent_id"] = parent_id
    response = await client.get(object_service("/objects/tree"), params=params)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/objects/{object_id}")
async def get_object(object_id: str) -> dict:
    client = await get_client()
    response = await client.get(object_service(f"/objects/{object_id}"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/objects/{object_id}/tasks")
async def get_object_tasks(object_id: str) -> list[dict]:
    client = await get_client()
    response = await client.get(object_service(f"/objects/{object_id}/tasks"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/tasks/registry")
async def get_tasks_registry(
    parent_id: str | None = None,
    sort_by: str = "identifier",
    sort_order: str = "asc"
) -> dict:
    """Get tasks registry with statistics."""
    client = await get_client()
    params = {"sort_by": sort_by, "sort_order": sort_order}
    if parent_id:
        params["parent_id"] = parent_id
    response = await client.get(object_service("/tasks/registry"), params=params)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/tasks/registry/flat")
async def get_tasks_registry_flat() -> list[dict]:
    """Get flat tasks registry for scheme editor."""
    client = await get_client()
    response = await client.get(object_service("/tasks/registry/flat"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.post("/objects/batch")
async def get_objects_batch(object_ids: list[str]) -> list[dict]:
    """Get batch of objects with stats."""
    client = await get_client()
    response = await client.post(object_service("/objects/batch"), json=object_ids)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.post("/objects", status_code=201)
async def create_object(payload: dict) -> dict:
    client = await get_client()
    response = await client.post(object_service("/objects"), json=payload)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.patch("/objects/{object_id}")
async def patch_object(object_id: str, payload: dict) -> dict:
    client = await get_client()
    response = await client.patch(object_service(f"/objects/{object_id}"), json=payload)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.post("/objects/{object_id}/deletion", status_code=202)
async def request_deletion(object_id: str, payload: dict | None = None) -> dict:
    client = await get_client()
    response = await client.post(
        object_service(f"/objects/{object_id}/deletion"),
        json=payload or {},
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json() if response.content else {"status": "accepted"}


@router.get("/maps/levels")
async def get_surfaces() -> list[dict]:
    client = await get_client()
    response = await client.get(object_service("/maps/levels"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.post("/maps")
async def create_surface(payload: dict) -> dict:
    client = await get_client()
    response = await client.post(object_service("/maps"), json=payload)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.patch("/maps/{surface_id}")
async def patch_surface(surface_id: str, payload: dict) -> dict:
    client = await get_client()
    response = await client.patch(object_service(f"/maps/{surface_id}"), json=payload)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.delete("/maps/{surface_id}", status_code=204)
async def delete_surface(surface_id: str) -> None:
    client = await get_client()
    response = await client.delete(object_service(f"/maps/{surface_id}"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)


@router.get("/maps/{surface_id}/geometries")
async def get_surface_geometries(surface_id: str) -> list[dict]:
    """Get all geometries for a specific surface."""
    client = await get_client()
    response = await client.get(object_service(f"/maps/{surface_id}/geometries"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/dashboards/metrics")
async def get_metrics(parent_id: str | None = None) -> dict:
    client = await get_client()
    params = {}
    if parent_id:
        params["parent_id"] = parent_id
    response = await client.get(object_service("/dashboards/metrics"), params=params)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.post("/maps/upload")
async def upload_map_asset(file: UploadFile = File(...)) -> dict:
    """Proxy file upload to object-service."""
    client = await get_client()
    
    # Read file content
    content = await file.read()
    
    # Forward to object-service
    files = {"file": (file.filename, content, file.content_type)}
    response = await client.post(object_service("/maps/upload"), files=files)
    
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/maps/assets/{filename}")
async def get_map_asset(filename: str) -> StreamingResponse:
    """Proxy static file requests to object-service."""
    client = await get_client()
    response = await client.get(object_service(f"/maps/assets/{filename}"))
    
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    
    # Stream the file content back
    return StreamingResponse(
        iter([response.content]),
        media_type=response.headers.get("content-type", "application/octet-stream"),
        headers={
            "content-disposition": response.headers.get("content-disposition", ""),
        },
    )


@router.post("/objects/{object_id}/geometries", status_code=201)
async def create_object_geometries(
    object_id: str, 
    payload: list[dict],
    surface_id: str | None = None
) -> list[dict]:
    """Create or replace all geometries for an object.
    
    Args:
        surface_id: Optional surface ID to clear geometries from (used when deleting all geometries)
    """
    client = await get_client()
    params = {}
    if surface_id:
        params["surface_id"] = surface_id
    response = await client.post(
        object_service(f"/objects/{object_id}/geometries"),
        json=payload,
        params=params,
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/objects/{object_id}/geometries")
async def get_object_geometries(object_id: str) -> list[dict]:
    """Get all geometries for an object."""
    client = await get_client()
    response = await client.get(object_service(f"/objects/{object_id}/geometries"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.post("/objects/reorder", status_code=200)
async def reorder_objects(payload: list[dict]) -> dict:
    """Batch update sort_index for objects."""
    client = await get_client()
    response = await client.post(
        object_service("/objects/reorder"),
        json=payload,
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


# Import History routes
@router.get("/imports/latest")
async def get_latest_import() -> dict | None:
    """Get the most recent successful import."""
    client = await get_client()
    response = await client.get(object_service("/imports/latest"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/imports/history")
async def get_import_history(page: int = 1, page_size: int = 20) -> dict:
    """Get paginated import history."""
    client = await get_client()
    response = await client.get(
        object_service("/imports/history"),
        params={"page": page, "page_size": page_size}
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/imports/{import_id}")
async def get_import_by_id(import_id: str) -> dict:
    """Get a specific import by ID."""
    client = await get_client()
    response = await client.get(object_service(f"/imports/{import_id}"))
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


@router.get("/imports/{import_id}/changes")
async def get_import_changes(
    import_id: str,
    entity_type: str | None = None,
    change_type: str | None = None
) -> list[dict]:
    """Get detailed changes for a specific import."""
    client = await get_client()
    params = {}
    if entity_type:
        params["entity_type"] = entity_type
    if change_type:
        params["change_type"] = change_type
    response = await client.get(
        object_service(f"/imports/{import_id}/changes"),
        params=params
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()
