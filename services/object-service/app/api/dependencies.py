"""FastAPI dependencies for the object service."""

from collections.abc import AsyncGenerator

from fastapi import Depends

from app.core.config import get_settings
from app.core.events import RedisEventClient
from app.db import SessionLocal, get_db
from app.services import ObjectService


async def get_object_service(db=Depends(get_db)) -> AsyncGenerator[ObjectService, None]:
    settings = get_settings()
    events = RedisEventClient(url=settings.redis_url, prefix=settings.redis_channel_prefix)
    service = ObjectService(session=db, events=events)
    try:
        yield service
    finally:
        await events.close()

