from __future__ import annotations

import datetime as dt
import re
from typing import Any
from uuid import UUID

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI
from sqlalchemy import delete, select

from db.models import Commitment, DailyBrief, Person
from db.repos.people import relationship_health
from graph.state import CadenceState
from prompts.intelligence import (
    brief_repair_user_message,
    brief_shape_ok,
    intelligence_system,
)
from shared.models_registry import ModelRegistry, parse_model_overrides

_BRIEF_USER = re.compile(
    r"(?i)\b(morning\s+brief|daily\s+brief|today'?s?\s+brief|relationship\s+brief|generate\s+(the\s+)?brief)\b"
)


def _should_persist_web_brief(state: CadenceState) -> bool:
    if state.get("channel") != "web":
        return False
    plan = state.get("execution_plan") or {}
    if not isinstance(plan, dict):
        return False
    intent = str(plan.get("primaryIntent", "")).lower()
    if "brief" in intent:
        return True
    return bool(_BRIEF_USER.search(state.get("incoming_message") or ""))


async def intelligence_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    conf = config["configurable"]
    registry: ModelRegistry = conf["registry"]
    session = conf["db"]
    uid = UUID(state["user_id"])
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("intelligence", user_id=uid, overrides=overrides)
    llm = ChatOpenAI(
        model=resolved.model.replace("openai/", ""),
        temperature=0.3,
        api_key=conf.get("openai_api_key") or None,
    )
    people_r = await session.execute(
        select(Person).where(Person.user_id == uid).order_by(Person.last_contact_date.asc().nullsfirst())
    )
    people = list(people_r.scalars().all())
    today = dt.date.today()

    overdue: list[str] = []
    due_soon: list[str] = []
    unknown_contact: list[str] = []
    for p in people:
        h = relationship_health(p, today)
        aum = getattr(p, "aum_usd", None)
        risk = getattr(p, "risk_level", None)
        aum_bit = f", AUM ${float(aum):,.0f}" if aum is not None else ""
        risk_bit = f", book_risk={risk}" if risk else ""
        label = f"{p.name} ({p.relationship_type}, health={h}, cadence {p.contact_cadence_days}d{aum_bit}{risk_bit})"
        if p.last_contact_date is None:
            unknown_contact.append(f"{label} — last contact unknown")
        elif h == "overdue":
            delta = (today - p.last_contact_date).days
            overdue.append(f"{p.name} ({delta}d since last touch, cadence {p.contact_cadence_days}d{aum_bit})")
        elif h == "due":
            delta = (today - p.last_contact_date).days
            due_soon.append(f"{p.name} ({delta}d since last touch{aum_bit})")

    com_r = await session.execute(
        select(Commitment)
        .where(Commitment.user_id == uid, Commitment.status == "open")
        .order_by(Commitment.due_date.asc().nullslast(), Commitment.title.asc())
    )
    commitments = list(com_r.scalars().all())
    com_lines: list[str] = []
    overdue_com: list[str] = []
    for c in commitments[:20]:
        line = f"- {c.title} (priority {c.priority}"
        if c.due_date:
            line += f", due {c.due_date}"
            if c.due_date < today:
                overdue_com.append(f"- OVERDUE: {c.title} (was due {c.due_date})")
        line += ")"
        com_lines.append(line)

    cal = state.get("calendar_snapshot") or {"note": "Calendar not connected or empty."}
    cal_note = cal if isinstance(cal, dict) else {"raw": cal}
    events = cal_note.get("events") if isinstance(cal_note, dict) else None
    cal_lines = ""
    if isinstance(events, list) and events:
        cal_lines = "\n".join(
            f"- {e.get('start', '')}: {e.get('summary', '')}" for e in events[:15] if isinstance(e, dict)
        )
    else:
        cal_lines = str(cal_note.get("note") or cal_note)

    today_iso = today.isoformat()
    today_label = today.strftime("%A, %B %d, %Y")
    system = SystemMessage(
        content=intelligence_system(
            today_iso=today_iso,
            today_label=today_label,
            overdue=chr(10).join(overdue) or "None",
            due_soon=chr(10).join(due_soon) or "None",
            unknown_contact=chr(10).join(unknown_contact) or "None",
            com_lines=chr(10).join(com_lines) or "None",
            overdue_com=chr(10).join(overdue_com) or "None",
            cal_lines=cal_lines,
        )
    )
    gen_user = (
        f"Generate today's brief from this snapshot. Today's date is {today_iso} ({today_label}). "
        "Do not use any other calendar date."
    )
    out = await llm.ainvoke([system, gen_user])
    text = out.content if isinstance(out.content, str) else str(out.content)
    text = text.strip()
    cost = state.get("cost_usd", 0.0) + 0.0002
    ch = state.get("channel")
    needs_brief_shape = ch == "cron_brief" or (ch == "web" and _should_persist_web_brief(state))
    if needs_brief_shape and text and not brief_shape_ok(text):
        repair = await llm.ainvoke(
            [system, brief_repair_user_message(invalid_draft=text, today_iso=today_iso, today_label=today_label)]
        )
        text2 = repair.content if isinstance(repair.content, str) else str(repair.content)
        text = text2.strip()
        cost += 0.0002
    if ch == "web" and _should_persist_web_brief(state) and text:
        body = text.strip() or "…"
        corr = (state.get("correlation_id") or "")[:64] or "web"
        await session.execute(delete(DailyBrief).where(DailyBrief.user_id == uid, DailyBrief.day == today))
        session.add(
            DailyBrief(
                user_id=uid,
                day=today,
                body=body,
                correlation_id=corr,
            )
        )
        await session.flush()
    return {
        "response": text,
        "from_companion_chain": False,
        "cost_usd": cost,
    }
