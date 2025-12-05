"""Redis pub/sub helpers for domain events."""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any, AsyncIterator

import redis.asyncio as redis


def _json_serializer(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, set):
        return list(value)
    raise TypeError(f"Type {type(value).__name__} is not JSON serialisable")


@dataclass
class RedisEventClient:
    """Thin wrapper around a Redis connection for events."""

    url: str
    prefix: str = ""
    _client: redis.Redis | None = None

    async def _get_client(self) -> redis.Redis:
        if self._client is None:
            self._client = redis.from_url(self.url, decode_responses=True)
        return self._client

    def _qualify(self, channel: str) -> str:
        return f"{self.prefix}.{channel}" if self.prefix else channel

    async def publish(self, channel: str, payload: dict[str, Any]) -> None:
        client = await self._get_client()
        message = json.dumps(payload, default=_json_serializer)
        await client.publish(self._qualify(channel), message)

    @asynccontextmanager
    async def subscribe(self, channel: str) -> AsyncIterator[AsyncIterator[dict[str, Any]]]:
        client = await self._get_client()
        pubsub = client.pubsub()
        qualified = self._qualify(channel)
        await pubsub.subscribe(qualified)

        async def _listener() -> AsyncIterator[dict[str, Any]]:
            async for message in pubsub.listen():
                if message.get("type") != "message":
                    continue
                data = message.get("data")
                if isinstance(data, str):
                    yield json.loads(data)

        try:
            yield _listener()
        finally:
            await pubsub.unsubscribe(qualified)
            await pubsub.close()

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

