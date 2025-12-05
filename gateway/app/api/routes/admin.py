from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse

from app.services.http_client import auth_service, get_client, object_service

router = APIRouter(prefix="/api")


def _forward_headers(request: Request) -> dict[str, str]:
    headers: dict[str, str] = {}
    authorization = request.headers.get("Authorization")
    if authorization:
        headers["Authorization"] = authorization
    return headers


def _forward_params(request: Request) -> list[tuple[str, str]]:
    return list(request.query_params.multi_items())


@router.get("/users")
async def proxy_list_users(request: Request) -> list[dict]:
    client = await get_client()
    response = await client.get(
        auth_service("/users"),
        headers=_forward_headers(request),
        params=_forward_params(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.post("/users")
async def proxy_create_user(request: Request) -> dict:
    client = await get_client()
    payload = await request.json()
    response = await client.post(
        auth_service("/users"),
        json=payload,
        headers=_forward_headers(request),
        params=_forward_params(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.get("/users/{user_id}")
async def proxy_get_user(user_id: str, request: Request) -> dict:
    client = await get_client()
    response = await client.get(
        auth_service(f"/users/{user_id}"),
        headers=_forward_headers(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.patch("/users/{user_id}")
async def proxy_update_user(user_id: str, request: Request) -> dict:
    client = await get_client()
    payload = await request.json()
    response = await client.patch(
        auth_service(f"/users/{user_id}"),
        json=payload,
        headers=_forward_headers(request),
        params=_forward_params(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.delete("/users/{user_id}", status_code=204)
async def proxy_delete_user(user_id: str, request: Request) -> None:
    client = await get_client()
    response = await client.delete(
        auth_service(f"/users/{user_id}"),
        headers=_forward_headers(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())


@router.get("/roles")
async def proxy_list_roles(request: Request) -> list[dict]:
    client = await get_client()
    response = await client.get(
        auth_service("/roles"),
        headers=_forward_headers(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.get("/roles/permissions/all")
async def proxy_list_permissions(request: Request) -> list[dict]:
    client = await get_client()
    response = await client.get(
        auth_service("/roles/permissions/all"),
        headers=_forward_headers(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.post("/maps/upload")
async def proxy_upload_map(file: UploadFile, request: Request) -> dict:
    client = await get_client()
    files = {"file": (file.filename, await file.read(), file.content_type or "application/octet-stream")}
    response = await client.post(
        object_service("/maps/upload"),
        headers=_forward_headers(request),
        files=files,
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.get("/maps/assets/{filename}")
async def proxy_get_map_asset(filename: str, request: Request) -> StreamingResponse:
    client = await get_client()
    response = await client.get(
        object_service(f"/maps/assets/{filename}"),
        headers=_forward_headers(request),
        stream=True,
    )
    if response.status_code >= 400:
        detail = await response.aread()
        raise HTTPException(status_code=response.status_code, detail=detail.decode() or "Failed to fetch asset")

    headers = {"Content-Type": response.headers.get("content-type", "application/octet-stream")}
    return StreamingResponse(response.aiter_raw(), status_code=response.status_code, headers=headers)


@router.post("/schedule/upload")
async def proxy_upload_schedule(file: UploadFile, request: Request) -> dict:
    """Upload schedule file and get ID."""
    client = await get_client()
    files = {"file": (file.filename, await file.read(), file.content_type or "application/octet-stream")}
    response = await client.post(
        object_service("/schedule/upload"),
        headers=_forward_headers(request),
        files=files,
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.get("/schedule/{file_id}/analyze")
async def proxy_analyze_schedule(file_id: str, request: Request) -> dict:
    """Analyze uploaded schedule file."""
    client = await get_client()
    response = await client.get(
        object_service(f"/schedule/{file_id}/analyze"),
        headers=_forward_headers(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.post("/schedule/{file_id}/import")
async def proxy_import_schedule(file_id: str, request: Request) -> dict:
    """Import uploaded schedule with configuration in body."""
    client = await get_client()
    # Config is passed as JSON body
    payload = await request.json()
    
    response = await client.post(
        object_service(f"/schedule/{file_id}/import"),
        headers=_forward_headers(request),
        json=payload,
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.post("/system/reset-data", status_code=204)
async def proxy_reset_data(request: Request) -> None:
    """Reset all object data."""
    client = await get_client()
    # Calls object-service /api/admin/reset-data
    response = await client.post(
        object_service("/admin/reset-data"),
        headers=_forward_headers(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)


@router.get("/system/stats")
async def proxy_get_system_stats(request: Request) -> dict:
    """Get system object stats."""
    client = await get_client()
    response = await client.get(
        object_service("/admin/stats"),
        headers=_forward_headers(request),
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()
