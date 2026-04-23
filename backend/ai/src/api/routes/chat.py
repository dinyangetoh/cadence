from __future__ import annotations

import asyncio
import datetime as dt
import json
import uuid
from decimal import Decimal
from typing import Annotated
from uuid import UUID

import structlog
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from ulid import ULID

from api.deps import get_current_user, get_valkey
from db.models import AgentRun, ChatMessage, ChatThread, User
from db.session import get_db
from engine.runner import invoke_agent_graph
from engine.sse import register_run
from graph.state import CadenceState

router = APIRouter(prefix="/chat", tags=["chat"])
log = structlog.get_logger()


class ThreadCreate(BaseModel):
    title: str | None = None


class ThreadOut(BaseModel):
    thread_id: uuid.UUID


class MessageCreate(BaseModel):
    thread_id: uuid.UUID
    text: str
    idempotency_key: str | None = None


class MessageAccepted(BaseModel):
    message_id: uuid.UUID
    run_id: str
    stream_url: str


@router.post("/threads", response_model=ThreadOut)
async def create_thread(
    body: ThreadCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    t = ChatThread(user_id=user.id, channel="web", title=body.title)
    db.add(t)
    await db.commit()
    await db.refresh(t)
    return ThreadOut(thread_id=t.id)


class ThreadListItem(BaseModel):
    thread_id: uuid.UUID
    title: str | None
    last_message_at: str | None
    preview: str | None = None


@router.get("/threads", response_model=list[ThreadListItem])
async def list_threads(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    r = await db.execute(
        select(ChatThread)
        .where(ChatThread.user_id == user.id)
        .order_by(ChatThread.last_message_at.desc().nullslast())
    )
    rows = r.scalars().all()
    return [
        ThreadListItem(
            thread_id=t.id,
            title=t.title,
            last_message_at=t.last_message_at.isoformat() if t.last_message_at else None,
        )
        for t in rows
    ]


class MessageRow(BaseModel):
    id: uuid.UUID
    role: str
    content: str
    created_at: str
    agent_run_id: uuid.UUID | None


@router.get("/threads/{thread_id}/messages", response_model=list[MessageRow])
async def list_messages(
    thread_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    tr = await db.execute(
        select(ChatThread).where(ChatThread.id == thread_id, ChatThread.user_id == user.id)
    )
    if not tr.scalar_one_or_none():
        raise HTTPException(status_code=404)
    r = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.thread_id == thread_id)
        .order_by(ChatMessage.created_at.asc())
    )
    msgs = r.scalars().all()
    return [
        MessageRow(
            id=m.id,
            role=m.role,
            content=m.content,
            created_at=m.created_at.isoformat(),
            agent_run_id=m.agent_run_id,
        )
        for m in msgs
    ]


@router.post("/messages", response_model=MessageAccepted, status_code=status.HTTP_202_ACCEPTED)
async def post_message(
    body: MessageCreate,
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    valkey = get_valkey(request)
    tr = await db.execute(
        select(ChatThread).where(ChatThread.id == body.thread_id, ChatThread.user_id == user.id)
    )
    thread = tr.scalar_one_or_none()
    if not thread:
        raise HTTPException(status_code=404)
    if body.idempotency_key:
        cache_key = f"chat:idemp:{user.id}:{body.idempotency_key}"
        cached = await valkey.get(cache_key)
        if cached:
            data = json.loads(cached)
            return MessageAccepted(
                message_id=UUID(data["message_id"]),
                run_id=data["run_id"],
                stream_url=data["stream_url"],
            )
    run_id = str(ULID())
    um = ChatMessage(thread_id=body.thread_id, user_id=user.id, role="user", content=body.text, channel="web")
    db.add(um)
    thread.last_message_at = dt.datetime.now(dt.UTC)
    await db.flush()
    await db.commit()

    if body.idempotency_key:
        await valkey.set_json(
            f"chat:idemp:{user.id}:{body.idempotency_key}",
            {
                "message_id": str(um.id),
                "run_id": run_id,
                "stream_url": f"/chat/stream?run_id={run_id}",
            },
            ex=3600,
        )

    graph = request.app.state.graph
    langgraph_thread = f"{user.id}:web:{body.thread_id}"

    asyncio.create_task(
        _run_chat_job(graph, valkey, langgraph_thread, run_id, user.id, body.thread_id, body.text)
    )

    return MessageAccepted(
        message_id=um.id,
        run_id=run_id,
        stream_url=f"/chat/stream?run_id={run_id}",
    )


async def _run_chat_job(graph, valkey, langgraph_thread, run_id, user_id, thread_id, text):
    from db.session import get_session_factory

    state: CadenceState = {
        "user_id": str(user_id),
        "channel": "web",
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
            log.exception("chat_job_failed", run_id=run_id)
            return
        def _dec(key: str) -> Decimal | None:
            v = out.get(key)
            if v is None:
                return None
            return Decimal(str(v))

        ar = AgentRun(
            user_id=user_id,
            channel="web",
            correlation_id=run_id,
            execution_plan=out.get("execution_plan"),
            cost_usd=_dec("cost_usd"),
            quality_score=_dec("quality_score"),
            judge_score=_dec("judge_score"),
            judge_feedback=out.get("judge_feedback"),
            judge_payload=out.get("judge_payload"),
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
            channel="web",
        )
        session.add(am)
        tr = await session.execute(select(ChatThread).where(ChatThread.id == thread_id))
        th = tr.scalar_one_or_none()
        if th:
            th.last_message_at = dt.datetime.now(dt.UTC)
        await session.commit()


@router.get("/stream")
async def stream(run_id: str, request: Request):
    raw_last = request.headers.get("last-event-id") or request.headers.get("Last-Event-ID") or "0"
    try:
        after_seq = int(raw_last)
    except ValueError:
        after_seq = 0
    q = await register_run(run_id, after_seq=after_seq)

    async def gen():
        while True:
            item = await q.get()
            if item is None:
                break
            seq, event, data = item
            yield f"id: {seq}\nevent: {event}\ndata: {data}\n\n"

    headers = {
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
    }
    return StreamingResponse(gen(), media_type="text/event-stream", headers=headers)
