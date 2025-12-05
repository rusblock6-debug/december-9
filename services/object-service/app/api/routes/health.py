"""Health check endpoint for the object service."""

from fastapi import APIRouter


router = APIRouter()


@router.get("/healthz", summary="Service health check")
async def healthcheck() -> dict[str, str]:
    """Return a simple response for readiness probes."""

    return {"status": "ok"}

