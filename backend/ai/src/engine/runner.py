from __future__ import annotations

import asyncio
import datetime as dt
import uuid
from collections.abc import Mapping
from datetime import date
from typing import Any
from uuid import UUID

import structlog
from langchain_community.callbacks import get_openai_callback
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command, Interrupt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models import UserSettings
from engine.guardrails import daily_cost_key
from engine.sse import close_run, emit
from graph.state import CadenceState
from shared.models_registry import ModelRegistry, parse_model_overrides
from shared.pending_commit import pending_commit_redis_key, strip_pending_commit
from shared.settings import Settings, get_settings
from shared.valkey import ValkeyClient

log = structlog.get_logger()

_NODE_STEP_LABELS: dict[str, str] = {
    "concierge": "Planning…",
    "memory": "Loading your book…",
    "research_triage": "Checking if live research is needed…",
    "research_hitl": "Waiting for your confirmation…",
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


def _needs_input_payload(intr: Interrupt) -> dict[str, Any]:
    v = intr.value
    base: dict[str, Any] = {"interrupt_id": intr.id}
    if isinstance(v, dict):
        return {**base, **v}
    return {**base, "kind": "prompt", "prompt": str(v)}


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


def _build_invoke_config(
    *,
    s: Settings,
    langgraph_thread_id: str,
    run_id: str,
    user_id: UUID,
    db: AsyncSession,
    valkey: ValkeyClient,
    overrides: dict[str, Any],
    channel: str | None,
) -> tuple[dict[str, Any], uuid.UUID]:
    trace_run_id = uuid.uuid4()
    configurable: dict[str, Any] = {
        "thread_id": langgraph_thread_id,
        "db": db,
        "valkey": valkey,
        "registry": ModelRegistry(s),
        "openai_api_key": s.openai_api_key,
        "model_overrides": overrides,
    }
    if channel == "web":
        configurable["sse_run_id"] = run_id
    run_label = (s.langsmith_run_name or "").strip() or "Cadence"
    full_config: dict[str, Any] = {
        "run_id": trace_run_id,
        "run_name": run_label,
        "configurable": configurable,
        "metadata": {"correlation_id": run_id, "channel": channel or "unknown"},
        "tags": [channel or "unknown", f"corr:{run_id}"],
    }
    return full_config, trace_run_id


async def _stream_graph_to_sse(
    *,
    graph: CompiledStateGraph,
    stream_input: CadenceState | Command[Any],
    full_config: dict[str, Any],
    run_id: str,
) -> tuple[dict[str, Any] | None, bool, list[dict[str, str]]]:
    out: dict[str, Any] | None = None
    hitl_interrupted = False
    timeline: list[dict[str, str]] = []
    async for item in graph.astream(stream_input, config=full_config, stream_mode=["updates", "values"]):
        parsed = _normalize_astream_item(item)
        if parsed is None:
            log.debug("graph_astream_unexpected_item", item_type=type(item).__name__)
            continue
        mode, chunk = parsed
        if mode == "updates" and isinstance(chunk, Mapping):
            intrs = chunk.get("__interrupt__")
            if intrs:
                for intr in intrs:
                    if isinstance(intr, Interrupt):
                        await emit(run_id, "needs_input", _needs_input_payload(intr))
                hitl_interrupted = True
                break
            now = dt.datetime.now(dt.UTC).isoformat()
            for node_name in chunk:
                if node_name == "__interrupt__":
                    continue
                label = _label_for_graph_node(str(node_name))
                entry = {"node": str(node_name), "at": now}
                timeline.append(entry)
                await emit(
                    run_id,
                    "node_end",
                    {"node": str(node_name), "label": label, "at": now},
                )
        elif mode == "values" and chunk is not None:
            if isinstance(chunk, Mapping):
                out = dict(chunk)
    return out, hitl_interrupted, timeline


async def _finalize_graph_invocation(
    *,
    run_id: str,
    trace_run_id: uuid.UUID,
    user_id: UUID,
    channel: str | None,
    chat_thread_id: str | None,
    out: dict[str, Any],
    actual_cost: float,
    valkey: ValkeyClient,
    s: Settings,
) -> dict[str, Any]:
    if not isinstance(out, dict):
        out = {}
    cost_usd = actual_cost if actual_cost > 0 else float(out.get("cost_usd", 0) or 0)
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
                "thread_id": chat_thread_id,
            },
            ex=3600,
        )
        if channel == "web":
            pending_commit_payload = {"title": pend_title, "token": run_id}
    out = dict(out)
    out["response"] = resp_display
    cite_out: list[dict[str, Any]] | None = None
    cites = out.get("research_citations")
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
    summary_raw = (out.get("research_summary") or "") or ""
    summary_out: str | None = str(summary_raw)[:8000] if str(summary_raw).strip() else None
    # flush run cost to daily accumulator (powers the guardrails daily cap check)
    if cost_usd > 0:
        try:
            today_str = date.today().isoformat()
            await valkey.incrbyfloat_expire(daily_cost_key(str(user_id), today_str), cost_usd, ex=86400)
        except Exception:
            pass

    await emit(
        run_id,
        "final",
        {
            "response": resp_display or None,
            "run_id": run_id,
            "langsmith_run_id": str(trace_run_id),
            "langsmith_run_url": ls_url,
            "cost_usd": cost_usd,
            "quality_score": out.get("quality_score"),
            "judge_score": out.get("judge_score"),
            "judge_feedback": out.get("judge_feedback"),
            "judge_flags": out.get("judge_flags"),
            "judge_payload": out.get("judge_payload"),
            "execution_plan": plan,
            "pending_commit": pending_commit_payload,
            "research_summary": summary_out,
            "research_citations": cite_out,
        },
    )
    await emit(run_id, "done", {})
    await close_run(run_id)
    result = dict(out)
    result["langsmith_run_url"] = ls_url
    result["langsmith_run_id"] = str(trace_run_id)
    result["cost_usd"] = cost_usd
    return result


async def resume_agent_graph(
    *,
    db: AsyncSession,
    valkey: ValkeyClient,
    graph: CompiledStateGraph,
    langgraph_thread_id: str,
    run_id: str,
    user_id: UUID,
    channel: str,
    resume_value: Any,
    chat_thread_id: str | None,
) -> dict[str, Any]:
    s = get_settings()
    overrides = await load_model_overrides(db, user_id)
    structlog.contextvars.bind_contextvars(
        correlation_id=run_id,
        user_id=str(user_id),
        channel=channel,
    )
    full_config, trace_run_id = _build_invoke_config(
        s=s,
        langgraph_thread_id=langgraph_thread_id,
        run_id=run_id,
        user_id=user_id,
        db=db,
        valkey=valkey,
        overrides=overrides,
        channel=channel,
    )
    t0 = dt.datetime.now(dt.UTC)
    log.info("graph_resume_start", channel=channel, thread_id=langgraph_thread_id)
    await emit(run_id, "node_start", {"node": "graph", "at": t0.isoformat()})
    cmd = Command(resume=resume_value)
    hitl_interrupted = False
    out: dict[str, Any] | None = None
    node_timeline: list[dict[str, str]] = []
    actual_cost = 0.0
    try:
        with get_openai_callback() as cb:
            out, hitl_interrupted, node_timeline = await _stream_graph_to_sse(
                graph=graph, stream_input=cmd, full_config=full_config, run_id=run_id
            )
            if hitl_interrupted:
                actual_cost = cb.total_cost
            elif out is None:
                out = await graph.ainvoke(cmd, config=full_config)
                if not isinstance(out, dict):
                    out = {}
                actual_cost = cb.total_cost
            else:
                if not isinstance(out, dict):
                    out = {}
                actual_cost = cb.total_cost
    except Exception as e:
        log.exception("graph_resume_failed", run_id=run_id, error=str(e))
        await emit(run_id, "final", {"error": str(e), "run_id": run_id})
        await close_run(run_id)
        raise
    if hitl_interrupted:
        await emit(run_id, "done", {})
        await close_run(run_id)
        log.info("graph_resume_hitl_pause", duration_ms=round((dt.datetime.now(dt.UTC) - t0).total_seconds() * 1000))
        return {"__hitl_pending__": True}
    result = await _finalize_graph_invocation(
        run_id=run_id,
        trace_run_id=trace_run_id,
        user_id=user_id,
        channel=channel,
        chat_thread_id=chat_thread_id,
        out=out,
        actual_cost=actual_cost,
        valkey=valkey,
        s=s,
    )
    result["node_timeline"] = node_timeline
    log.info(
        "graph_resume_complete",
        duration_ms=round((dt.datetime.now(dt.UTC) - t0).total_seconds() * 1000),
        cost_usd=result.get("cost_usd"),
    )
    return result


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
    ch = state.get("channel")
    structlog.contextvars.bind_contextvars(
        correlation_id=run_id,
        user_id=str(user_id),
        channel=ch or "unknown",
    )
    full_config, trace_run_id = _build_invoke_config(
        s=s,
        langgraph_thread_id=langgraph_thread_id,
        run_id=run_id,
        user_id=user_id,
        db=db,
        valkey=valkey,
        overrides=overrides,
        channel=ch,
    )
    t0 = dt.datetime.now(dt.UTC)
    log.info("graph_run_start", channel=ch or "unknown", thread_id=langgraph_thread_id)
    await emit(run_id, "node_start", {"node": "graph", "at": t0.isoformat()})
    out: dict[str, Any] | None = None
    hitl_interrupted = False
    node_timeline: list[dict[str, str]] = []
    actual_cost = 0.0
    try:
        with get_openai_callback() as cb:
            out, hitl_interrupted, node_timeline = await _stream_graph_to_sse(
                graph=graph,
                stream_input=state,
                full_config=full_config,
                run_id=run_id,
            )
            if hitl_interrupted:
                actual_cost = cb.total_cost
            elif out is None:
                out = await graph.ainvoke(state, config=full_config)
                actual_cost = cb.total_cost
            else:
                actual_cost = cb.total_cost
    except Exception as e:
        log.exception("graph_failed", run_id=run_id, error=str(e))
        await emit(run_id, "final", {"error": str(e), "run_id": run_id})
        await close_run(run_id)
        raise

    if hitl_interrupted:
        await emit(run_id, "done", {})
        await close_run(run_id)
        log.info("graph_run_hitl_pause", duration_ms=round((dt.datetime.now(dt.UTC) - t0).total_seconds() * 1000))
        return {"__hitl_pending__": True}

    if not isinstance(out, dict):
        out = {}
    result = await _finalize_graph_invocation(
        run_id=run_id,
        trace_run_id=trace_run_id,
        user_id=user_id,
        channel=ch,
        chat_thread_id=state.get("chat_thread_id"),
        out=out,
        actual_cost=actual_cost,
        valkey=valkey,
        s=s,
    )
    result["node_timeline"] = node_timeline
    log.info(
        "graph_run_complete",
        duration_ms=round((dt.datetime.now(dt.UTC) - t0).total_seconds() * 1000),
        cost_usd=result.get("cost_usd"),
        quality_score=out.get("quality_score"),
        judge_score=out.get("judge_score"),
    )
    return result
