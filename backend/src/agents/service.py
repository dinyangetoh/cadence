from __future__ import annotations

import datetime as dt
from typing import Any
from uuid import UUID

import structlog
from langgraph.graph.state import CompiledStateGraph
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from agents import sse_bus
from agents.state import OrbitState
from db.models import UserSettings
from shared.models_registry import ModelRegistry, parse_model_overrides
from shared.settings import get_settings
from shared.valkey import ValkeyClient

log = structlog.get_logger()


async def load_model_overrides(db: AsyncSession, user_id: UUID) -> dict:
    r = await db.execute(select(UserSettings).where(UserSettings.user_id == user_id))
    row = r.scalar_one_or_none()
    if not row:
        return {}
    return parse_model_overrides(row.model_overrides)


async def invoke_orbit(
    *,
    db: AsyncSession,
    valkey: ValkeyClient,
    graph: CompiledStateGraph,
    state: OrbitState,
    langgraph_thread_id: str,
    run_id: str,
    user_id: UUID,
) -> dict[str, Any]:
    s = get_settings()
    overrides = await load_model_overrides(db, user_id)
    configurable: dict[str, Any] = {
        "thread_id": langgraph_thread_id,
        "db": db,
        "valkey": valkey,
        "registry": ModelRegistry(s),
        "openai_api_key": s.openai_api_key,
        "model_overrides": overrides,
    }
    await sse_bus.emit(run_id, "node_start", {"node": "graph", "at": dt.datetime.now(dt.UTC).isoformat()})
    ch = state.get("channel") or "unknown"
    try:
        out = await graph.ainvoke(
            state,
            config={
                "configurable": configurable,
                "metadata": {"correlation_id": run_id, "channel": ch},
                "tags": [ch, f"corr:{run_id}"],
            },
        )
    except Exception as e:
        log.exception("graph_failed", run_id=run_id, error=str(e))
        await sse_bus.emit(run_id, "final", {"error": str(e), "run_id": run_id})
        await sse_bus.close_run(run_id)
        raise
    plan = out.get("execution_plan")
    await sse_bus.emit(
        run_id,
        "final",
        {
            "response": out.get("response"),
            "run_id": run_id,
            "langsmith_run_url": out.get("langsmith_run_url"),
            "cost_usd": out.get("cost_usd", 0),
            "quality_score": out.get("quality_score"),
            "execution_plan": plan,
        },
    )
    await sse_bus.emit(run_id, "done", {})
    await sse_bus.close_run(run_id)
    return out
