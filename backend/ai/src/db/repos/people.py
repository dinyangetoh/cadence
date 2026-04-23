from __future__ import annotations

import datetime as dt
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models import Person


def relationship_health(person: Person, today: dt.date | None = None) -> str:
    today = today or dt.date.today()
    if person.last_contact_date is None:
        return "unknown"
    delta = (today - person.last_contact_date).days
    if delta <= max(0, person.contact_cadence_days - 4):
        return "ok"
    if delta <= person.contact_cadence_days:
        return "due"
    return "overdue"


async def find_person_by_id(session: AsyncSession, user_id: UUID, person_id: UUID) -> Person | None:
    r = await session.execute(select(Person).where(Person.user_id == user_id, Person.id == person_id))
    return r.scalar_one_or_none()


async def find_person_by_name_ci(session: AsyncSession, user_id: UUID, name: str) -> Person | None:
    n = name.strip()
    if not n:
        return None
    r = await session.execute(
        select(Person).where(Person.user_id == user_id, func.lower(Person.name) == n.lower())
    )
    return r.scalar_one_or_none()
