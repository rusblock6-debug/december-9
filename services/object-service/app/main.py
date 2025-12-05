"""Entrypoint for the object service FastAPI application."""

import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from fastapi.staticfiles import StaticFiles
from app.api.routes import api_router
from app.core.config import get_settings
from app.core.events import RedisEventClient
from app.db.session import SessionLocal
from app.services import ObjectService
from app.services.scheme_migration import run_migration


settings = get_settings()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    events = RedisEventClient(url=settings.redis_url, prefix=settings.redis_channel_prefix)
    session = SessionLocal()
    object_service = ObjectService(session=session, events=events)
    
    # Run scheme migration on startup
    try:
        logger.info("Running scheme migration check...")
        migration_session = SessionLocal()
        migration_result = run_migration(migration_session)
        migration_session.close()
        logger.info(f"Scheme migration completed: {migration_result}")
    except Exception as e:
        logger.error(f"Scheme migration failed: {e}")
        # Don't crash the app if migration fails
    
    try:
        yield
    finally:
        await events.close()
        session.close()


def create_app() -> FastAPI:
    """Instantiate and configure the FastAPI application."""

    app = FastAPI(title=settings.app_name, debug=settings.debug, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router)

    # Mount static files
    app.mount("/static", StaticFiles(directory="app/static"), name="static")

    # Debug routes
    for route in app.routes:
        if hasattr(route, "methods"):
             print(f"Route: {route.path} methods={route.methods}")
        else:
             print(f"Route: {route.path}")

    return app


app = create_app()

