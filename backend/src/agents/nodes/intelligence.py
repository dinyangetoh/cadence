from __future__ import annotations

import datetime as dt
from typing import Any
from uuid import UUID

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI
from sqlalchemy import select

from agents.state import OrbitState
from db.models import Commitment, Person
from db.repos.people import relationship_health
from shared.models_registry import ModelRegistry, parse_model_overrides


async def intelligence_node(state: OrbitState, config: RunnableConfig) -> dict[str, Any]:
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
        label = f"{p.name} ({p.relationship_type}, health={h}, cadence {p.contact_cadence_days}d)"
        if p.last_contact_date is None:
            unknown_contact.append(f"{label} — last contact unknown")
        elif h == "overdue":
            delta = (today - p.last_contact_date).days
            overdue.append(f"{p.name} ({delta}d since last touch, cadence {p.contact_cadence_days}d)")
        elif h == "due":
            delta = (today - p.last_contact_date).days
            due_soon.append(f"{p.name} ({delta}d since last touch)")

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

    system = SystemMessage(
        content=(
            "You are the Intelligence agent producing the daily brief. "
            "Output exactly three sections with headings on their own lines: "
            "ACTION\n...\nRADAR\n...\nFLAG\n...\n"
            "Ground every line in the data below; do not invent people or events.\n\n"
            f"Overdue relationships (past cadence):\n{chr(10).join(overdue) or 'None'}\n\n"
            f"Due soon:\n{chr(10).join(due_soon) or 'None'}\n\n"
            f"Unknown last-contact:\n{chr(10).join(unknown_contact) or 'None'}\n\n"
            f"Open commitments:\n{chr(10).join(com_lines) or 'None'}\n\n"
            f"Overdue commitments:\n{chr(10).join(overdue_com) or 'None'}\n\n"
            f"Calendar (next ~7d):\n{cal_lines}"
        )
    )
    out = await llm.ainvoke([system, "Generate today's brief from this snapshot."])
    text = out.content if isinstance(out.content, str) else str(out.content)
    return {
        "response": text.strip(),
        "cost_usd": state.get("cost_usd", 0.0) + 0.0002,
    }
