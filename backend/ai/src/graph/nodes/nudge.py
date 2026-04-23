from __future__ import annotations

import datetime as dt
import json
from typing import Any
from uuid import UUID

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from db.models import NudgeLog, Person
from graph.state import CadenceState
from prompts.nudge import nudge_decision_system, nudge_message_system
from shared.models_registry import ModelRegistry, parse_model_overrides
from shared.valkey import ValkeyClient

NUDGE_KIND_CRON = "cron_nudge"
MAX_NUDGES_SENT_PER_DAY = 2


async def nudge_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    conf = config["configurable"]
    registry: ModelRegistry = conf["registry"]
    session = conf["db"]
    uid = UUID(state["user_id"])
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("nudge", user_id=uid, overrides=overrides)
    vk: ValkeyClient | None = conf.get("valkey")
    today = dt.date.today()
    day_key = today.isoformat()
    cost_base = state.get("cost_usd", 0.0)

    existing = await session.execute(
        select(NudgeLog).where(
            NudgeLog.user_id == uid,
            NudgeLog.day == today,
            NudgeLog.kind == NUDGE_KIND_CRON,
        )
    )
    if existing.scalar_one_or_none():
        return {"response": None, "from_companion_chain": False, "cost_usd": cost_base}

    people_r = await session.execute(select(Person).where(Person.user_id == uid).limit(20))
    people = list(people_r.scalars().all())
    gaps = []
    for p in people:
        if p.last_contact_date and p.contact_cadence_days:
            delta = (today - p.last_contact_date).days
            if delta > p.contact_cadence_days:
                gaps.append(p.name)
    llm = ChatOpenAI(
        model=resolved.model.replace("openai/", ""),
        temperature=0.2,
        api_key=conf.get("openai_api_key") or None,
        model_kwargs={"response_format": {"type": "json_object"}},
    )
    system = SystemMessage(content=nudge_decision_system(gaps_repr=gaps or "none listed"))
    out = await llm.ainvoke([system, "Should we nudge the user today?"])
    raw = out.content if isinstance(out.content, str) else str(out.content)
    try:
        data = json.loads(raw)
        should = bool(data.get("should_fire", False))
    except json.JSONDecodeError:
        should = bool(gaps)
    cost = cost_base + 0.00015
    if not should:
        return {"response": None, "from_companion_chain": False, "cost_usd": cost}

    if vk:
        c = await vk.incr_expire(f"nudge_sent:{uid}:{day_key}", 86400)
        if c > MAX_NUDGES_SENT_PER_DAY:
            return {"response": None, "from_companion_chain": False, "cost_usd": cost}

    people_ctx = "\n".join(
        f"- {p.name} ({p.relationship_type}): "
        f"{(today - p.last_contact_date).days if p.last_contact_date else '?'}d since last contact, "
        f"cadence {p.contact_cadence_days}d"
        for p in people
        if p.name in gaps
    )
    msg_llm = ChatOpenAI(
        model=resolved.model.replace("openai/", ""),
        temperature=0.7,
        api_key=conf.get("openai_api_key") or None,
    )
    msg_system = SystemMessage(
        content=nudge_message_system(people_ctx=people_ctx or "general — no specific gap data")
    )
    msg_out = await msg_llm.ainvoke([msg_system, "Write the nudge now."])
    msg = msg_out.content if isinstance(msg_out.content, str) else str(msg_out.content)
    cost += 0.00015
    try:
        async with session.begin_nested():
            session.add(
                NudgeLog(
                    user_id=uid,
                    day=today,
                    kind=NUDGE_KIND_CRON,
                    payload={"text": msg},
                )
            )
            await session.flush()
    except IntegrityError:
        return {"response": None, "from_companion_chain": False, "cost_usd": cost}

    return {
        "response": msg,
        "from_companion_chain": False,
        "cost_usd": cost + 0.00005,
    }
