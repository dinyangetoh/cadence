from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from typing import Any

_buffers: dict[str, list[tuple[str, str]]] = defaultdict(list)
_queues: dict[str, asyncio.Queue[tuple[str, str] | None]] = {}
_lock = asyncio.Lock()


async def register_run(run_id: str) -> asyncio.Queue[tuple[str, str] | None]:
    async with _lock:
        if run_id in _queues:
            return _queues[run_id]
        q: asyncio.Queue[tuple[str, str] | None] = asyncio.Queue()
        _queues[run_id] = q
        for ev, data in _buffers.get(run_id, []):
            await q.put((ev, data))
        return q


async def emit(run_id: str, event: str, data: dict[str, Any]) -> None:
    line = json.dumps(data)
    async with _lock:
        buf = _buffers[run_id]
        if len(buf) < 200:
            buf.append((event, line))
        q = _queues.get(run_id)
    if q:
        await q.put((event, line))


async def close_run(run_id: str) -> None:
    async with _lock:
        q = _queues.pop(run_id, None)
    if q:
        await q.put(None)
