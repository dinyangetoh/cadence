from __future__ import annotations

import asyncio
import datetime as dt
import uuid
from collections.abc import Mapping
from typing import Any
from uuid import UUID

import structlog
from langchain_community.callbacks import get_openai_callback
from langgraph.graph.state import CompiledStateGraph
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models import UserSettings
from engine.sse import close_run, emit
from graph.state import CadenceState
from shared.models_registry import ModelRegistry, parse_model_overrides
from shared.pending_commit import pending_commit_redis_key, strip_pending_commit
from shared.settings import get_settings
from shared.valkey import ValkeyClient

log = structlog.get_logger()

_NODE_STEP_LABELS: dict[str, str] = {
    "concierge": "Planning…",
    "memory": "Loading your book…",
    "research_triage": "Checking if live research is needed…",
    "research": "Searching sources…",
    "companion": "Writing your reply…",
    "intelligence": "Generating brief…",
    "quality": "Reviewing quality…",
    "judge": "Final check…",
    "nudge": "Preparing nudge…",
}


def _label_for_graph_node(node_name: str) -> str:
    return _NODE_STEP_LABELS.get(
        node_name,
        node_name.replace("_", " ").title() + "…",
    )


def _normalize_astream_item(item: Any) -> tuple[Any, Any] | None:
    if not isinstance(item, tuple):
        return None
    if len(item) == 2:
        return item[0], item[1]
    if len(item) == 3:
        return item[1], item[2]
    return None


async def load_model_overrides(db: AsyncSession, user_id: UUID) -> dict:
    r = await db.execute(select(UserSettings).where(UserSettings.user_id == user_id))
    row = r.scalar_one_or_none()
    if not row:
        return {}
    return parse_model_overrides(row.model_overrides)


async def _fetch_langsmith_url(run_id: uuid.UUID, api_key: str) -> str | None:
    try:
        from langsmith import Client as LsClient

        ls = LsClient(api_key=api_key)
        run = await asyncio.to_thread(ls.read_run, str(run_id))
        return run.url
    except Exception:
        return None


async def invoke_agent_graph(
    *,
    db: AsyncSession,
    valkey: ValkeyClient,
    graph: CompiledStateGraph,
    state: CadenceState,
    langgraph_thread_id: str,
    run_id: str,
    user_id: UUID,
) -> dict[str, Any]:
    s = get_settings()
    overrides = await load_model_overrides(db, user_id)

    # Deterministic trace root ID so we can fetch the URL from LangSmith after the run.
    trace_run_id = uuid.uuid4()

    configurable: dict[str, Any] = {
        "thread_id": langgraph_thread_id,
        "db": db,
        "valkey": valkey,
        "registry": ModelRegistry(s),
        "openai_api_key": s.openai_api_key,
        "model_overrides": overrides,
    }
    if state.get("channel") == "web":
        configurable["sse_run_id"] = run_id
    run_label = (s.langsmith_run_name or "").strip() or "Cadence"
    full_config: dict[str, Any] = {
        "run_id": trace_run_id,
        "run_name": run_label,
        "configurable": configurable,
        "metadata": {"correlation_id": run_id, "channel": state.get("channel") or "unknown"},
        "tags": [state.get("channel") or "unknown", f"corr:{run_id}"],
    }
    await emit(run_id, "node_start", {"node": "graph", "at": dt.datetime.now(dt.UTC).isoformat()})
    out: dict[str, Any] | None = None
    try:
        with get_openai_callback() as cb:
            async for item in graph.astream(state, config=full_config, stream_mode=["updates", "values"]):
                parsed = _normalize_astream_item(item)
                if parsed is None:
                    log.debug("graph_astream_unexpected_item", item_type=type(item).__name__)
                    continue
                mode, chunk = parsed
                if mode == "updates" and isinstance(chunk, Mapping):
                    now = dt.datetime.now(dt.UTC).isoformat()
                    for node_name in chunk:
                        label = _label_for_graph_node(node_name)
                        await emit(
                            run_id,
                            "node_end",
                            {"node": node_name, "label": label, "at": now},
                        )
                elif mode == "values" and chunk is not None:
                    if isinstance(chunk, Mapping):
                        out = dict(chunk)
            if out is None:
                out = await graph.ainvoke(state, config=full_config)
        actual_cost = cb.total_cost
    except Exception as e:
        log.exception("graph_failed", run_id=run_id, error=str(e))
        await emit(run_id, "final", {"error": str(e), "run_id": run_id})
        await close_run(run_id)
        raise

    if not isinstance(out, dict):
        out = {}

    # Use actual token cost when available; fall back to node-accumulated estimate.
    cost_usd = actual_cost if actual_cost > 0 else float(out.get("cost_usd", 0) or 0)

    # Fetch LangSmith trace URL if tracing is enabled.
    ls_url: str | None = None
    if s.langsmith_api_key:
        ls_url = await _fetch_langsmith_url(trace_run_id, s.langsmith_api_key)

    plan = out.get("execution_plan") if isinstance(out, dict) else None
    resp_raw = ((out.get("response") if isinstance(out, dict) else None) or "").strip()
    resp_display, pend_title = strip_pending_commit(resp_raw)
    pending_commit_payload = None
    if pend_title:
        await valkey.set_json(
            pending_commit_redis_key(run_id),
            {
                "user_id": str(user_id),
                "title": pend_title[:512],
                "thread_id": state.get("chat_thread_id"),
            },
            ex=3600,
        )
        if state.get("channel") == "web":
            pending_commit_payload = {"title": pend_title, "token": run_id}
    if isinstance(out, dict):
        out = dict(out)
        out["response"] = resp_display

    cite_out: list[dict[str, Any]] | None = None
    cites = out.get("research_citations") if isinstance(out, dict) else None
    if isinstance(cites, list) and cites:
        cite_out = []
        for c in cites[:12]:
            if not isinstance(c, dict):
                continue
            cite_out.append(
                {
                    "title": str(c.get("title", ""))[:512],
                    "url": str(c.get("url", ""))[:1024],
                    "snippet": str(c.get("snippet", ""))[:400],
                }
            )
    summary_raw = (out.get("research_summary") if isinstance(out, dict) else None) or ""
    summary_out: str | None = str(summary_raw)[:8000] if str(summary_raw).strip() else None

    await emit(
        run_id,
        "final",
        {
            "response": resp_display or None,
            "run_id": run_id,
            "langsmith_run_url": ls_url,
            "cost_usd": cost_usd,
            "quality_score": out.get("quality_score") if isinstance(out, dict) else None,
            "judge_score": out.get("judge_score") if isinstance(out, dict) else None,
            "judge_feedback": out.get("judge_feedback") if isinstance(out, dict) else None,
            "judge_flags": out.get("judge_flags") if isinstance(out, dict) else None,
            "judge_payload": out.get("judge_payload") if isinstance(out, dict) else None,
            "execution_plan": plan,
            "pending_commit": pending_commit_payload,
            "research_summary": summary_out,
            "research_citations": cite_out,
        },
    )
    await emit(run_id, "done", {})
    await close_run(run_id)
    if isinstance(out, Mapping):
        result = dict(out)
        result["langsmith_run_url"] = ls_url
        result["cost_usd"] = cost_usd
        return result
    return {}
