from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from shared.valkey import ValkeyClient

# ---------------------------------------------------------------------------
# Module-level Valkey reference — set from app startup via configure_valkey().
# When set, SSE events are written to Valkey Streams (XADD) so any Fargate
# task can serve any stream and clients can reconnect with Last-Event-ID.
# When None, falls back to the in-memory queue (local dev / no Redis).
# ---------------------------------------------------------------------------
_valkey: ValkeyClient | None = None


def configure_valkey(v: ValkeyClient) -> None:
    global _valkey
    _valkey = v


def is_valkey_configured() -> bool:
    return _valkey is not None


# ---------------------------------------------------------------------------
# In-memory fallback (single-task dev / test environments)
# ---------------------------------------------------------------------------
_buffers: dict[str, list[tuple[int, str, str]]] = defaultdict(list)
_queues: dict[str, asyncio.Queue[tuple[int, str, str] | None]] = {}
_seq: dict[str, int] = defaultdict(int)
_lock = asyncio.Lock()


async def _emit_valkey(run_id: str, event: str, data: dict[str, Any]) -> bool:
    if _valkey is None:
        return False
    try:
        fields = {"event": event, "data": json.dumps(data)}
        await _valkey.xadd(f"cadence:sse:{run_id}", fields)
        return True
    except Exception:
        return False


async def _emit_memory(run_id: str, event: str, data: dict[str, Any]) -> None:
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


async def emit(run_id: str, event: str, data: dict[str, Any]) -> None:
    ok = await _emit_valkey(run_id, event, data)
    if not ok:
        await _emit_memory(run_id, event, data)


async def close_run(run_id: str) -> None:
    # Valkey stream expires naturally (TTL set by xadd); clean up in-memory state.
    async with _lock:
        q = _queues.pop(run_id, None)
        _buffers.pop(run_id, None)
        _seq.pop(run_id, None)
    if q:
        await q.put(None)


async def register_run(
    run_id: str, *, after_seq: int = 0
) -> asyncio.Queue[tuple[int, str, str] | None]:
    """Register for the in-memory fallback stream."""
    async with _lock:
        if run_id in _queues:
            return _queues[run_id]
        q: asyncio.Queue[tuple[int, str, str] | None] = asyncio.Queue()
        _queues[run_id] = q
        for seq, event, data in _buffers.get(run_id, []):
            if seq > after_seq:
                await q.put((seq, event, data))
        return q
