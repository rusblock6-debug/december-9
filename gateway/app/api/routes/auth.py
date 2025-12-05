from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request

from app.services.http_client import auth_service, get_client

router = APIRouter(prefix="/api/auth")


@router.post("/login")
async def login(payload: dict) -> dict:
    client = await get_client()
    response = await client.post(auth_service("/auth/login"), json=payload)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()


@router.get("/me")
async def profile(request: Request) -> dict:
    client = await get_client()
    headers = {}
    authorization = request.headers.get("Authorization")
    if authorization:
        headers["Authorization"] = authorization
    response = await client.get(auth_service("/auth/me"), headers=headers)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.json())
    return response.json()





