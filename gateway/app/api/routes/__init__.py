from fastapi import APIRouter

from .admin import router as admin_router
from .auth import router as auth_router
from .dashboard import router as dashboard_router
from .events import router as events_router
from .schemes import router as schemes_router
from .icons import router as icons_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(dashboard_router)
api_router.include_router(admin_router)
api_router.include_router(events_router)
api_router.include_router(schemes_router)
api_router.include_router(icons_router)
