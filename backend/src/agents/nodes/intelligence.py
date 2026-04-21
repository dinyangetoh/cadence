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
        select(Person).where(Person.user_id == uid).order_by(Person.last_contact_date.asc()).limit(30)
    )
    people = list(people_r.scalars().all())
    today = dt.date.today()
    overdue = []
    for p in people:
        if p.last_contact_date and p.contact_cadence_days:
            delta = (today - p.last_contact_date).days
            if delta > p.contact_cadence_days:
                overdue.append(f"{p.name} ({delta}d since last contact, cadence {p.contact_cadence_days}d)")
    com_r = await session.execute(select(Commitment).where(Commitment.user_id == uid, Commitment.status == "open"))
    commitments = list(com_r.scalars().all())
    com_lines = [f"- {c.title} due {c.due_date}" for c in commitments[:10]]
    cal = state.get("calendar_snapshot") or {"note": "Calendar not connected or empty."}
    system = SystemMessage(
        content=(
            "You are the Intelligence agent producing the daily brief. "
            "Output 3 short sections separated by newlines: ACTION, RADAR, FLAG. "
            "Ground everything in the data provided.\n\n"
            f"Overdue relationships:\n{chr(10).join(overdue) or 'None'}\n\n"
            f"Open commitments:\n{chr(10).join(com_lines) or 'None'}\n\n"
            f"Calendar snapshot: {cal}"
        )
    )
    out = await llm.ainvoke([system, "Generate today's brief."])
    text = out.content if isinstance(out.content, str) else str(out.content)
    return {
        "response": text.strip(),
        "cost_usd": state.get("cost_usd", 0.0) + 0.0002,
    }
