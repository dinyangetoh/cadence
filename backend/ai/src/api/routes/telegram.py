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
from db.models import AgentRun, ChatMessage, ChatThread, Commitment, User, UserSettings
from db.session import get_db, get_session_factory
from engine.runner import invoke_agent_graph
from graph.state import CadenceState
from shared.pending_commit import pending_commit_redis_key
from shared.settings import get_settings
from shared.telegram_client import answer_callback_query, download_voice_file, send_message
from shared.transcription import transcribe_audio_bytes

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

        nt = out.get("node_timeline")
        node_timeline: list[dict[str, Any]] | None = nt if isinstance(nt, list) else None
        ls_id = out.get("langsmith_run_id")
        langsmith_run_id = str(ls_id)[:128] if ls_id else None

        ar = AgentRun(
            user_id=user_id,
            channel="telegram",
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
        reply = (out.get("response") or "").strip() or "…"
        reply_markup = None
        if await valkey.get_json(pending_commit_redis_key(run_id)):
            reply_markup = {
                "inline_keyboard": [
                    [
                        {"text": "Save commitment", "callback_data": f"pcc:{run_id}"},
                        {"text": "Dismiss", "callback_data": f"pcn:{run_id}"},
                    ]
                ]
            }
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
            await send_message(chat_id=chat_id, text=reply, reply_markup=reply_markup)
        except Exception:
            log.exception("telegram_send_failed", run_id=run_id)


async def _handle_telegram_callback(
    *,
    cb: dict[str, Any],
    request: Request,
    db: AsyncSession,
) -> TelegramWebhookAck:
    cq_id = str(cb.get("id") or "")
    from_ = cb.get("from") or {}
    tg_uid = from_.get("id")
    data = str(cb.get("data") or "")[:128]
    valkey = get_valkey(request)
    if not cq_id or not tg_uid:
        return TelegramWebhookAck()

    if data.startswith("pcc:"):
        run_id = data[4:]
        payload = await valkey.get_json(pending_commit_redis_key(run_id))
        if not payload:
            await answer_callback_query(callback_query_id=cq_id, text="Request expired")
            return TelegramWebhookAck()
        user = await _get_or_create_telegram_user(db, int(tg_uid))
        if str(user.id) != str(payload.get("user_id")):
            await answer_callback_query(callback_query_id=cq_id, text="Not allowed")
            return TelegramWebhookAck()
        db.add(
            Commitment(
                user_id=user.id,
                title=str(payload.get("title", "Commitment"))[:512],
                type="personal",
                priority="medium",
                status="open",
            )
        )
        await valkey.delete(pending_commit_redis_key(run_id))
        await db.commit()
        await answer_callback_query(callback_query_id=cq_id, text="Commitment saved")
        return TelegramWebhookAck()

    if data.startswith("pcn:"):
        run_id = data[4:]
        await valkey.delete(pending_commit_redis_key(run_id))
        await answer_callback_query(callback_query_id=cq_id, text="Dismissed")
        return TelegramWebhookAck()

    await answer_callback_query(callback_query_id=cq_id)
    return TelegramWebhookAck()


@router.post("/webhook", response_model=TelegramWebhookAck)
async def telegram_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    x_telegram_bot_api_secret_token: str | None = Header(default=None, convert_underscores=False),
):
    _verify_secret(x_telegram_bot_api_secret_token)
    body: dict[str, Any] = await request.json()
    valkey = get_valkey(request)
    update_id = body.get("update_id")
    if update_id is not None:
        idem_key = f"telegram:idemp:{update_id}"
        if not await valkey.set_nx(idem_key, "1", ex=300):
            return TelegramWebhookAck()

    if body.get("callback_query"):
        return await _handle_telegram_callback(cb=body["callback_query"], request=request, db=db)

    if update_id is None:
        return TelegramWebhookAck()

    msg = body.get("message") or body.get("edited_message")
    if not msg:
        return TelegramWebhookAck()

    from_ = msg.get("from") or {}
    telegram_user_id = from_.get("id")
    chat = msg.get("chat") or {}
    chat_id = chat.get("id")
    if not telegram_user_id or not chat_id:
        return TelegramWebhookAck()

    text: str | None = None
    if "text" in msg:
        text = (msg.get("text") or "").strip()
    elif "voice" in msg:
        s = get_settings()
        if not s.openai_api_key:
            log.warning("telegram_voice_no_openai")
            return TelegramWebhookAck()
        voice = msg.get("voice") or {}
        file_id = voice.get("file_id")
        if not file_id:
            return TelegramWebhookAck()
        try:
            audio_bytes, fname = await download_voice_file(file_id=str(file_id))
            text = (
                await transcribe_audio_bytes(audio_bytes=audio_bytes, api_key=s.openai_api_key, filename=fname)
            ).strip()
        except Exception:
            log.exception("telegram_voice_transcribe_failed")
            return TelegramWebhookAck()
    elif "audio" in msg:
        s = get_settings()
        if not s.openai_api_key:
            return TelegramWebhookAck()
        audio = msg.get("audio") or {}
        file_id = audio.get("file_id")
        if not file_id:
            return TelegramWebhookAck()
        try:
            audio_bytes, fname = await download_voice_file(file_id=str(file_id))
            text = (
                await transcribe_audio_bytes(audio_bytes=audio_bytes, api_key=s.openai_api_key, filename=fname)
            ).strip()
        except Exception:
            log.exception("telegram_audio_transcribe_failed")
            return TelegramWebhookAck()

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
