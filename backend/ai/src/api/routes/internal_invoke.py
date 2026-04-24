from __future__ import annotations

import asyncio
import datetime as dt
from decimal import Decimal
from typing import Any
from uuid import UUID

import structlog
from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy import select
from ulid import ULID

from db.models import AgentRun, ChatMessage, ChatThread
from db.session import get_session_factory
from engine.runner import invoke_agent_graph, resume_agent_graph
from engine.sse import is_valkey_configured, register_run
from graph.state import CadenceState
from shared.calendar_tokens import seal_refresh_token
from shared.settings import get_settings

router = APIRouter(tags=["internal"])
log = structlog.get_logger()

_SSE_KEEPALIVE_SEC = 15.0


class InternalInvokeBody(BaseModel):
    user_id: UUID
    thread_id: UUID
    text: str
    channel: str = "web"
    run_id: str | None = None


class InternalInvokeAccepted(BaseModel):
    run_id: str


class InternalResumeBody(BaseModel):
    user_id: UUID
    thread_id: UUID
    channel: str = "web"
    resume: Any = None
    run_id: str | None = None


class SealPlainBody(BaseModel):
    plaintext: str


class SealOut(BaseModel):
    sealed: str


@router.post("/crypto/seal-calendar-token", response_model=SealOut)
async def seal_calendar_token(body: SealPlainBody):
    return SealOut(sealed=seal_refresh_token(body.plaintext, get_settings()))


@router.post("/invoke", response_model=InternalInvokeAccepted)
async def internal_invoke(body: InternalInvokeBody, request: Request):
    """Run agent graph after Nest persisted the user message. Background job writes assistant + AgentRun."""
    valkey = request.app.state.valkey
    graph = request.app.state.graph
    run_id = (body.run_id or "").strip() or str(ULID())
    langgraph_thread = f"{body.user_id}:{body.channel}:{body.thread_id}"

    asyncio.create_task(
        _run_chat_job(
            graph,
            valkey,
            langgraph_thread,
            run_id,
            body.user_id,
            body.thread_id,
            body.text,
            body.channel,
        )
    )
    return InternalInvokeAccepted(run_id=run_id)


@router.post("/resume", response_model=InternalInvokeAccepted)
async def internal_resume(body: InternalResumeBody, request: Request):
    valkey = request.app.state.valkey
    graph = request.app.state.graph
    run_id = (body.run_id or "").strip() or str(ULID())
    langgraph_thread = f"{body.user_id}:{body.channel}:{body.thread_id}"
    asyncio.create_task(
        _run_resume_job(
            graph,
            valkey,
            langgraph_thread,
            run_id,
            body.user_id,
            body.thread_id,
            body.channel,
            body.resume,
        )
    )
    return InternalInvokeAccepted(run_id=run_id)


async def _run_resume_job(
    graph: Any,
    valkey: Any,
    langgraph_thread: str,
    run_id: str,
    user_id: UUID,
    thread_id: UUID,
    channel: str,
    resume_value: Any,
) -> None:
    async with get_session_factory()() as session:
        try:
            out = await resume_agent_graph(
                db=session,
                valkey=valkey,
                graph=graph,
                langgraph_thread_id=langgraph_thread,
                run_id=run_id,
                user_id=user_id,
                channel=channel,
                resume_value=resume_value,
                chat_thread_id=str(thread_id),
            )
        except Exception:
            log.exception("internal_resume_job_failed", run_id=run_id)
            return

        if out.get("__hitl_pending__"):
            return

        def _dec(key: str) -> Decimal | None:
            v = out.get(key)
            if v is None:
                return None
            return Decimal(str(v))

        nt = out.get("node_timeline")
        node_timeline: list[dict[str, Any]] | None = nt if isinstance(nt, list) else None
        ls_id = out.get("langsmith_run_id")
        langsmith_run_id = str(ls_id)[:128] if ls_id else None

        ar = AgentRun(
            user_id=user_id,
            channel=channel,
            correlation_id=run_id,
            langsmith_run_id=langsmith_run_id,
            langsmith_run_url=out.get("langsmith_run_url"),
            execution_plan=out.get("execution_plan"),
            cost_usd=_dec("cost_usd"),
            quality_score=_dec("quality_score"),
            judge_score=_dec("judge_score"),
            judge_feedback=out.get("judge_feedback"),
            judge_payload=out.get("judge_payload"),
            node_timeline=node_timeline,
            status="completed",
            finished_at=dt.datetime.now(dt.UTC),
        )
        session.add(ar)
        await session.flush()
        am = ChatMessage(
            thread_id=thread_id,
            user_id=user_id,
            role="assistant",
            content=out.get("response") or "",
            agent_run_id=ar.id,
            channel=channel,
        )
        session.add(am)
        tr = await session.execute(select(ChatThread).where(ChatThread.id == thread_id))
        th = tr.scalar_one_or_none()
        if th:
            th.last_message_at = dt.datetime.now(dt.UTC)
        await session.commit()


async def _run_chat_job(
    graph: Any,
    valkey: Any,
    langgraph_thread: str,
    run_id: str,
    user_id: UUID,
    thread_id: UUID,
    text: str,
    channel: str,
) -> None:
    state: CadenceState = {
        "user_id": str(user_id),
        "channel": channel,
        "incoming_message": text,
        "correlation_id": run_id,
        "chat_thread_id": str(thread_id),
        "cost_usd": 0.0,
    }
    async with get_session_factory()() as session:
        try:
            out = await invoke_agent_graph(
                db=session,
                valkey=valkey,
                graph=graph,
                state=state,
                langgraph_thread_id=langgraph_thread,
                run_id=run_id,
                user_id=user_id,
            )
        except Exception:
            log.exception("internal_chat_job_failed", run_id=run_id)
            return

        if out.get("__hitl_pending__"):
            return

        def _dec(key: str) -> Decimal | None:
            v = out.get(key)
            if v is None:
                return None
            return Decimal(str(v))

        nt = out.get("node_timeline")
        node_timeline: list[dict[str, Any]] | None = nt if isinstance(nt, list) else None
        ls_id = out.get("langsmith_run_id")
        langsmith_run_id = str(ls_id)[:128] if ls_id else None

        ar = AgentRun(
            user_id=user_id,
            channel=channel,
            correlation_id=run_id,
            langsmith_run_id=langsmith_run_id,
            langsmith_run_url=out.get("langsmith_run_url"),
            execution_plan=out.get("execution_plan"),
            cost_usd=_dec("cost_usd"),
            quality_score=_dec("quality_score"),
            judge_score=_dec("judge_score"),
            judge_feedback=out.get("judge_feedback"),
            judge_payload=out.get("judge_payload"),
            node_timeline=node_timeline,
            status="completed",
            finished_at=dt.datetime.now(dt.UTC),
        )
        session.add(ar)
        await session.flush()
        am = ChatMessage(
            thread_id=thread_id,
            user_id=user_id,
            role="assistant",
            content=out.get("response") or "",
            agent_run_id=ar.id,
            channel=channel,
        )
        session.add(am)
        tr = await session.execute(select(ChatThread).where(ChatThread.id == thread_id))
        th = tr.scalar_one_or_none()
        if th:
            th.last_message_at = dt.datetime.now(dt.UTC)
        await session.commit()


@router.get("/stream")
async def internal_stream(run_id: str, request: Request):
    from fastapi.responses import StreamingResponse

    from engine import sse as sse_bus

    _sse_headers = {
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
    }

    if is_valkey_configured():
        valkey = sse_bus._valkey
        # Valkey Streams path — survives task restarts, supports reconnect via Last-Event-ID
        raw_last = (
            request.headers.get("last-event-id")
            or request.headers.get("Last-Event-ID")
            or "0-0"
        )
        if raw_last in ("0", ""):
            raw_last = "0-0"
        stream_key = f"cadence:sse:{run_id}"

        async def gen_valkey():
            last_id = raw_last
            while True:
                try:
                    entries = await valkey.xread_blocking(
                        stream_key, last_id, count=100, block_ms=int(_SSE_KEEPALIVE_SEC * 1000)
                    )
                except Exception:
                    yield ": keepalive\n\n"
                    continue
                if not entries:
                    yield ": keepalive\n\n"
                    continue
                for entry_id, fields in entries:
                    last_id = entry_id
                    event = fields.get("event", "message")
                    data = fields.get("data", "{}")
                    yield f"id: {entry_id}\nevent: {event}\ndata: {data}\n\n"
                    if event == "done":
                        return

        return StreamingResponse(gen_valkey(), media_type="text/event-stream", headers=_sse_headers)

    # In-memory fallback (local dev without Valkey)
    raw_last = request.headers.get("last-event-id") or request.headers.get("Last-Event-ID") or "0"
    try:
        after_seq = int(raw_last)
    except ValueError:
        after_seq = 0
    q = await register_run(run_id, after_seq=after_seq)

    async def gen_memory():
        while True:
            try:
                item = await asyncio.wait_for(q.get(), timeout=_SSE_KEEPALIVE_SEC)
            except TimeoutError:
                yield ": keepalive\n\n"
                continue
            if item is None:
                break
            seq, event, data = item
            yield f"id: {seq}\nevent: {event}\ndata: {data}\n\n"

    return StreamingResponse(gen_memory(), media_type="text/event-stream", headers=_sse_headers)
