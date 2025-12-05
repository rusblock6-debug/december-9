"""API router definitions for the object service."""

from fastapi import APIRouter

from . import health, objects, admin, schemes, icons


api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(objects.router, prefix="/api", tags=["objects"])
api_router.include_router(admin.router, prefix="/api/admin", tags=["admin"])
api_router.include_router(schemes.router, prefix="/api/schemes", tags=["schemes"])
api_router.include_router(icons.router, prefix="/api/icons", tags=["icons"])
