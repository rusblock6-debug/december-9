"""Redis pub/sub helpers for the gateway."""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any, AsyncIterator

import redis.asyncio as redis


def _default_serializer(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    raise TypeError(f"Unsupported type {type(value)!r}")


@dataclass
class RedisStream:
    url: str
    prefix: str = ""
    _client: redis.Redis | None = None

    async def _client_instance(self) -> redis.Redis:
        if self._client is None:
            self._client = redis.from_url(self.url, decode_responses=True)
        return self._client

    def _channel(self, name: str) -> str:
        return f"{self.prefix}.{name}" if self.prefix else name

    async def publish(self, channel: str, payload: dict[str, Any]) -> None:
        client = await self._client_instance()
        await client.publish(self._channel(channel), json.dumps(payload, default=_default_serializer))

    @asynccontextmanager
    async def subscribe(self, channel: str) -> AsyncIterator[AsyncIterator[dict[str, Any]]]:
        client = await self._client_instance()
        pubsub = client.pubsub()
        qualified = self._channel(channel)
        await pubsub.subscribe(qualified)

        async def iterator() -> AsyncIterator[dict[str, Any]]:
            async for message in pubsub.listen():
                if message.get("type") != "message":
                    continue
                data = message.get("data")
                if isinstance(data, str):
                    try:
                        yield json.loads(data)
                    except json.JSONDecodeError:
                        continue

        try:
            yield iterator()
        finally:
            await pubsub.unsubscribe(qualified)
            await pubsub.close()

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

