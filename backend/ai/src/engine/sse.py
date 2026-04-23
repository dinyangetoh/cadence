from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from typing import Any

_buffers: dict[str, list[tuple[int, str, str]]] = defaultdict(list)
_queues: dict[str, asyncio.Queue[tuple[int, str, str] | None]] = {}
_seq: dict[str, int] = defaultdict(int)
_lock = asyncio.Lock()


async def register_run(run_id: str, *, after_seq: int = 0) -> asyncio.Queue[tuple[int, str, str] | None]:
    async with _lock:
        if run_id in _queues:
            return _queues[run_id]
        q: asyncio.Queue[tuple[int, str, str] | None] = asyncio.Queue()
        _queues[run_id] = q
        for seq, event, data in _buffers.get(run_id, []):
            if seq > after_seq:
                await q.put((seq, event, data))
        return q


async def emit(run_id: str, event: str, data: dict[str, Any]) -> None:
    line = json.dumps(data)
    async with _lock:
        _seq[run_id] += 1
        seq = _seq[run_id]
        buf = _buffers[run_id]
        if len(buf) < 200:
            buf.append((seq, event, line))
        q = _queues.get(run_id)
    if q:
        await q.put((seq, event, line))


async def close_run(run_id: str) -> None:
    async with _lock:
        q = _queues.pop(run_id, None)
        _buffers.pop(run_id, None)
        _seq.pop(run_id, None)
    if q:
        await q.put(None)
