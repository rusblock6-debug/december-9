"""Shared HTTP client for proxying requests."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

import httpx

from app.core.config import get_settings

_client: httpx.AsyncClient | None = None


async def get_client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(timeout=httpx.Timeout(60.0))
    return _client


@asynccontextmanager
async def lifespan(app: Any) -> AsyncIterator[None]:  # pragma: no cover - signature enforced by FastAPI
    try:
        yield
    finally:
        global _client
        if _client is not None:
            await _client.aclose()
            _client = None


def auth_service(path: str) -> str:
    settings = get_settings()
    return f"{settings.auth_service_url.rstrip('/')}/{path.lstrip('/')}"


def object_service(path: str) -> str:
    settings = get_settings()
    return f"{settings.object_service_url.rstrip('/')}/{path.lstrip('/')}"

