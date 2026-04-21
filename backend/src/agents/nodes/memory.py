from __future__ import annotations

from typing import Any
from uuid import UUID

from langchain_core.runnables import RunnableConfig
from sqlalchemy import select

from agents.state import OrbitState
from db.models import Person


async def memory_node(state: OrbitState, config: RunnableConfig) -> dict[str, Any]:
    session = config["configurable"]["db"]
    uid = UUID(state["user_id"])
    result = await session.execute(select(Person).where(Person.user_id == uid).limit(50))
    people = list(result.scalars().all())
    if not people:
        return {
            "relationship_context": "No people in your orbit yet.",
            "relevant_people": [],
        }
    lines = []
    refs = []
    for p in people:
        lines.append(
            f"- {p.name} ({p.relationship_type}, priority {p.priority}), "
            f"cadence {p.contact_cadence_days}d, last contact: {p.last_contact_date or 'unknown'}"
        )
        if p.cultural_context:
            lines.append(f"  cultural context: {p.cultural_context[:200]}")
        refs.append({"id": str(p.id), "name": p.name})
    return {
        "relationship_context": "\n".join(lines),
        "relevant_people": refs,
    }
