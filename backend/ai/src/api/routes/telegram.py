from __future__ import annotations

import asyncio
import datetime as dt
import secrets
from decimal import Decimal
from typing import Any
from uuid import UUID

import structlog
from argon2 import PasswordHasher
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from ulid import ULID

from api.deps import get_valkey
from db.models import AgentRun, ChatMessage, ChatThread, User, UserSettings
from db.session import get_db, get_session_factory
from engine.runner import invoke_agent_graph
from graph.state import CadenceState
from shared.settings import get_settings
from shared.telegram_client import send_message

router = APIRouter(prefix="/telegram", tags=["telegram"])
log = structlog.get_logger()
ph = PasswordHasher()


class TelegramWebhookAck(BaseModel):
    ok: bool = True


def _verify_secret(x_telegram_bot_api_secret_token: str | None) -> None:
    s = get_settings()
    if not s.telegram_webhook_secret:
        return
    if x_telegram_bot_api_secret_token != s.telegram_webhook_secret:
        raise HTTPException(status_code=401, detail="Invalid webhook secret")


async def _get_or_create_telegram_user(db: AsyncSession, telegram_user_id: int) -> User:
    r = await db.execute(select(User).where(User.telegram_id == telegram_user_id))
    existing = r.scalar_one_or_none()
    if existing:
        return existing
    email = f"tg_{telegram_user_id}@telegram.local"
    r2 = await db.execute(select(User).where(User.email == email))
    by_email = r2.scalar_one_or_none()
    if by_email:
        by_email.telegram_id = telegram_user_id
        await db.commit()
        await db.refresh(by_email)
        return by_email
    pw = secrets.token_urlsafe(24)
    user = User(email=email, password_hash=ph.hash(pw), telegram_id=telegram_user_id)
    db.add(user)
    await db.flush()
    db.add(UserSettings(user_id=user.id))
    await db.commit()
    await db.refresh(user)
    return user


async def _find_or_create_tg_thread(session: AsyncSession, user_id: UUID, chat_id: int) -> ChatThread:
    title_key = f"tg:{chat_id}"
    r = await session.execute(
        select(ChatThread).where(
            ChatThread.user_id == user_id,
            ChatThread.channel == "telegram",
            ChatThread.title == title_key,
        )
    )
    t = r.scalar_one_or_none()
    if t:
        return t
    t = ChatThread(user_id=user_id, channel="telegram", title=title_key)
    session.add(t)
    await session.flush()
    return t


async def _run_telegram_job(
    *,
    graph,
    valkey,
    user_id: UUID,
    chat_id: int,
    text: str,
    run_id: str,
) -> None:
    async with get_session_factory()() as session:
        thread = await _find_or_create_tg_thread(session, user_id, chat_id)
        thread_id = thread.id
        um = ChatMessage(
            thread_id=thread_id,
            user_id=user_id,
            role="user",
            content=text,
            channel="telegram",
        )
        session.add(um)
        thread.last_message_at = dt.datetime.now(dt.UTC)
        await session.commit()

    langgraph_thread = f"{user_id}:telegram:{thread_id}"
    state: CadenceState = {
        "user_id": str(user_id),
        "channel": "telegram",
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
            log.exception("telegram_job_failed", run_id=run_id)
            try:
                await send_message(chat_id=chat_id, text="Sorry, something went wrong. Try again shortly.")
            except Exception:
                log.exception("telegram_send_failed_after_error")
            return

        def _dec(key: str) -> Decimal | None:
            v = out.get(key)
            if v is None:
                return None
            return Decimal(str(v))

        ar = AgentRun(
            user_id=user_id,
            channel="telegram",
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
        reply = (out.get("response") or "").strip() or "…"
        am = ChatMessage(
            thread_id=thread_id,
            user_id=user_id,
            role="assistant",
            content=reply,
            agent_run_id=ar.id,
            channel="telegram",
        )
        session.add(am)
        tr = await session.execute(select(ChatThread).where(ChatThread.id == thread_id))
        th = tr.scalar_one_or_none()
        if th:
            th.last_message_at = dt.datetime.now(dt.UTC)
        await session.commit()

        try:
            await send_message(chat_id=chat_id, text=reply)
        except Exception:
            log.exception("telegram_send_failed", run_id=run_id)


@router.post("/webhook", response_model=TelegramWebhookAck)
async def telegram_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    x_telegram_bot_api_secret_token: str | None = Header(default=None, convert_underscores=False),
):
    _verify_secret(x_telegram_bot_api_secret_token)
    body: dict[str, Any] = await request.json()
    update_id = body.get("update_id")
    if update_id is None:
        return TelegramWebhookAck()

    valkey = get_valkey(request)
    idem_key = f"telegram:idemp:{update_id}"
    if not await valkey.set_nx(idem_key, "1", ex=300):
        return TelegramWebhookAck()

    msg = body.get("message") or body.get("edited_message")
    if not msg or "text" not in msg:
        return TelegramWebhookAck()

    from_ = msg.get("from") or {}
    telegram_user_id = from_.get("id")
    chat = msg.get("chat") or {}
    chat_id = chat.get("id")
    if not telegram_user_id or not chat_id:
        return TelegramWebhookAck()

    text = (msg.get("text") or "").strip()
    if not text:
        return TelegramWebhookAck()

    user = await _get_or_create_telegram_user(db, int(telegram_user_id))
    run_id = str(ULID())
    graph = request.app.state.graph

    asyncio.create_task(
        _run_telegram_job(
            graph=graph,
            valkey=valkey,
            user_id=user.id,
            chat_id=int(chat_id),
            text=text,
            run_id=run_id,
        )
    )
    return TelegramWebhookAck()


@router.get("/webhook")
async def telegram_webhook_probe():
    return {"status": "ok"}
