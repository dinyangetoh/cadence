from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any
from uuid import UUID

import structlog
from sqlalchemy import delete, select
from ulid import ULID

from db.models import AgentRun, DailyBrief, User
from db.session import get_session_factory
from engine.runner import invoke_agent_graph
from graph.state import CadenceState
from shared.google_calendar import build_calendar_snapshot
from shared.settings import Settings
from workers.sqs import parse_sqs_body

log = structlog.get_logger()


async def run_daily_brief_for_user(
    *,
    graph,
    valkey,
    settings: Settings,
    user_id: UUID,
) -> None:
    if not settings.openai_api_key:
        log.warning("brief_skipped_no_openai", user_id=str(user_id))
        return

    run_id = str(ULID())
    async with get_session_factory()() as session:
        calendar = await build_calendar_snapshot(session, user_id, settings=settings)

    langgraph_thread = f"{user_id}:cron_brief:{run_id}"
    state: CadenceState = {
        "user_id": str(user_id),
        "channel": "cron_brief",
        "incoming_message": (
            "Generate today's relationship brief: who needs attention, open commitments, "
            "and calendar highlights."
        ),
        "correlation_id": run_id,
        "calendar_snapshot": calendar,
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
            log.exception("brief_graph_failed", user_id=str(user_id), run_id=run_id)
            return

        body = (out.get("response") or "").strip() or "…"
        today = dt.date.today()
        await session.execute(delete(DailyBrief).where(DailyBrief.user_id == user_id, DailyBrief.day == today))
        session.add(
            DailyBrief(
                user_id=user_id,
                day=today,
                body=body,
                correlation_id=run_id,
            )
        )
        qs = out.get("quality_score")
        js = out.get("judge_score")
        nt = out.get("node_timeline")
        node_timeline: list[dict[str, Any]] | None = nt if isinstance(nt, list) else None
        ls_id = out.get("langsmith_run_id")
        langsmith_run_id = str(ls_id)[:128] if ls_id else None

        ar = AgentRun(
            user_id=user_id,
            channel="cron_brief",
            correlation_id=run_id,
            langsmith_run_id=langsmith_run_id,
            langsmith_run_url=out.get("langsmith_run_url"),
            execution_plan=out.get("execution_plan"),
            cost_usd=Decimal(str(out.get("cost_usd") or 0)),
            quality_score=Decimal(str(qs)) if qs is not None else None,
            judge_score=Decimal(str(js)) if js is not None else None,
            judge_feedback=out.get("judge_feedback"),
            judge_payload=out.get("judge_payload"),
            node_timeline=node_timeline,
            status="completed",
            finished_at=dt.datetime.now(dt.UTC),
        )
        session.add(ar)
        await session.commit()
        log.info("brief_saved", user_id=str(user_id), run_id=run_id)


async def run_brief_from_sqs_body(
    *,
    graph,
    valkey,
    settings: Settings,
    raw_body: str,
) -> None:
    body = parse_sqs_body(raw_body)
    uid = body.get("user_id")
    target: list[UUID]
    if uid:
        target = [UUID(str(uid))]
    else:
        async with get_session_factory()() as session:
            r = await session.execute(select(User.id))
            target = [row[0] for row in r.all()]
    for user_id in target:
        await run_daily_brief_for_user(graph=graph, valkey=valkey, settings=settings, user_id=user_id)
