from __future__ import annotations

from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models import Person
from db.repos.people import relationship_health


async def build_book_view(
    session: AsyncSession,
    user_id: UUID,
    *,
    recall_lines: list[str] | None = None,
) -> tuple[str, list[dict[str, Any]]]:
    result = await session.execute(select(Person).where(Person.user_id == user_id).limit(80))
    people = list(result.scalars().all())
    recall_lines = recall_lines or []

    if not people:
        ctx = "No people in your orbit yet."
        if recall_lines:
            ctx += "\n" + "\n".join(recall_lines)
        return ctx, []

    lines: list[str] = []
    refs: list[dict[str, Any]] = []
    for p in people:
        h = relationship_health(p)
        aum = getattr(p, "aum_usd", None)
        risk = getattr(p, "risk_level", None)
        life = getattr(p, "life_event_notes", None)
        extra: list[str] = []
        if aum is not None:
            extra.append(f"AUM ~${float(aum):,.0f}")
        if risk:
            extra.append(f"book risk: {risk}")
        suffix = f" ({', '.join(extra)})" if extra else ""
        lines.append(
            f"- {p.name} (id={p.id}) ({p.relationship_type}, priority {p.priority}, contact health: {h}){suffix}, "
            f"cadence {p.contact_cadence_days}d, last contact: {p.last_contact_date or 'unknown'}"
        )
        if life:
            lines.append(f"  life events / context: {str(life)[:280]}")
        if p.cultural_context:
            lines.append(f"  cultural context: {p.cultural_context[:200]}")
        if p.notes:
            lines.append(f"  notes: {p.notes[:200]}")
        refs.append({"id": str(p.id), "name": p.name, "health": h})
    if recall_lines:
        lines.append("Similar past turns:")
        lines.extend(recall_lines)

    return "\n".join(lines), refs
