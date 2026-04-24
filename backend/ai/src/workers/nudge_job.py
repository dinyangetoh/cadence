from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any
from uuid import UUID

import structlog
from sqlalchemy import select
from ulid import ULID

from db.models import AgentRun, NudgeLog, User
from db.session import get_session_factory
from engine.runner import invoke_agent_graph
from graph.state import CadenceState
from shared.settings import Settings
from workers.sqs import parse_sqs_body

log = structlog.get_logger()

NUDGE_KIND = "cron_nudge"


async def run_daily_nudge_for_user(
    *,
    graph,
    valkey,
    settings: Settings,
    user_id: UUID,
) -> None:
    if not settings.openai_api_key:
        log.warning("nudge_skipped_no_openai", user_id=str(user_id))
        return

    today = dt.date.today()
    async with get_session_factory()() as session:
        r = await session.execute(
            select(NudgeLog).where(
                NudgeLog.user_id == user_id,
                NudgeLog.day == today,
                NudgeLog.kind == NUDGE_KIND,
            )
        )
        if r.scalar_one_or_none():
            log.info("nudge_skip_already_sent", user_id=str(user_id), day=str(today))
            return

    run_id = str(ULID())
    langgraph_thread = f"{user_id}:cron_nudge:{run_id}"
    state: CadenceState = {
        "user_id": str(user_id),
        "channel": "cron_nudge",
        "incoming_message": "Nudge scan: decide if a short, gentle check-in is warranted today.",
        "correlation_id": run_id,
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
            log.exception("nudge_graph_failed", user_id=str(user_id), run_id=run_id)
            return

        qs = out.get("quality_score")
        js = out.get("judge_score")
        nt = out.get("node_timeline")
        node_timeline: list[dict[str, Any]] | None = nt if isinstance(nt, list) else None
        ls_id = out.get("langsmith_run_id")
        langsmith_run_id = str(ls_id)[:128] if ls_id else None

        ar = AgentRun(
            user_id=user_id,
            channel="cron_nudge",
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
        if out.get("response"):
            log.info("nudge_completed", user_id=str(user_id), run_id=run_id)
        else:
            log.info("nudge_no_message", user_id=str(user_id), run_id=run_id)


async def run_nudge_from_sqs_body(
    *,
    graph,
    valkey,
    settings: Settings,
    raw_body: str,
) -> None:
    body = parse_sqs_body(raw_body)
    uid = body.get("user_id")
    if uid:
        target = [UUID(str(uid))]
    else:
        async with get_session_factory()() as session:
            r = await session.execute(select(User.id))
            target = [row[0] for row in r.all()]
    for user_id in target:
        await run_daily_nudge_for_user(graph=graph, valkey=valkey, settings=settings, user_id=user_id)
