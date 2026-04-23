from __future__ import annotations

import json
from typing import Any

import redis.asyncio as redis

from shared.settings import get_settings


class ValkeyClient:
    def __init__(self, url: str | None = None):
        self._url = url or get_settings().valkey_url
        self._client: redis.Redis | None = None

    async def connect(self) -> None:
        if self._client is None:
            self._client = redis.from_url(self._url, decode_responses=True)

    async def close(self) -> None:
        if self._client:
            await self._client.aclose()
            self._client = None

    @property
    def raw(self) -> redis.Redis:
        if self._client is None:
            raise RuntimeError("Valkey not connected")
        return self._client

    async def set_nx(self, key: str, value: str, ex: int) -> bool:
        await self.connect()
        return bool(await self._client.set(name=key, value=value, nx=True, ex=ex))

    async def get(self, key: str) -> str | None:
        await self.connect()
        return await self._client.get(key)

    async def get_json(self, key: str) -> Any | None:
        raw = await self.get(key)
        if not raw:
            return None
        return json.loads(raw)

    async def set_json(self, key: str, obj: Any, ex: int) -> None:
        await self.connect()
        await self._client.set(name=key, value=json.dumps(obj), ex=ex)

    async def incr_expire(self, key: str, ex: int) -> int:
        await self.connect()
        v = int(await self._client.incr(key))
        if v == 1:
            await self._client.expire(key, ex)
        return v

    async def delete(self, key: str) -> None:
        await self.connect()
        await self._client.delete(key)
