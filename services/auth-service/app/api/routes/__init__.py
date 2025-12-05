"""API router definitions for the auth service."""

from fastapi import APIRouter

from . import auth, health, roles, users


api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(auth.router, tags=["auth"])
api_router.include_router(users.router, prefix="/api", tags=["users"])
api_router.include_router(roles.router, prefix="/api", tags=["roles"])
