from __future__ import annotations

import json
from typing import AsyncIterator

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
import redis.asyncio as redis

from app.core.config import get_settings

router = APIRouter(prefix="/api")


@router.get("/events/subscribe")
async def subscribe_events() -> StreamingResponse:
    settings = get_settings()
    redis_client = redis.from_url(settings.redis_url, decode_responses=True)
    channels = [
        f"{settings.redis_channel_prefix}.{settings.objects_channel}" if settings.redis_channel_prefix else settings.objects_channel,
    ]
    pubsub = redis_client.pubsub()
    await pubsub.subscribe(*channels)

    async def event_stream() -> AsyncIterator[bytes]:
        try:
            async for message in pubsub.listen():
                if message.get("type") != "message":
                    continue
                data = message.get("data")
                if isinstance(data, str):
                    payload = json.dumps({"type": "event", "payload": json.loads(data)})
                    yield f"data: {payload}\n\n".encode()
        finally:
            await pubsub.unsubscribe(*channels)
            await pubsub.close()
            await redis_client.aclose()

    return StreamingResponse(event_stream(), media_type="text/event-stream")

