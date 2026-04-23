from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, field_validator
from sqlalchemy import case, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_current_user
from db.models import Interaction, Person, User
from db.repos.people import relationship_health
from db.session import get_db

router = APIRouter(prefix="/people", tags=["people"])

RISK_LEVELS = frozenset({"green", "amber", "red"})


class PersonOut(BaseModel):
    id: UUID
    name: str
    relationship_type: str
    priority: str
    contact_cadence_days: int
    last_contact_date: dt.date | None
    aum_usd: Decimal | None
    risk_level: str | None
    life_event_notes: str | None
    cultural_context: str | None
    notes: str | None
    renewal_date: dt.date | None
    health: str


class PersonCreate(BaseModel):
    name: str
    relationship_type: str = "friend"
    priority: str = "medium"
    contact_cadence_days: int = 14
    last_contact_date: dt.date | None = None
    aum_usd: Decimal | None = None
    risk_level: Literal["green", "amber", "red"] | None = None
    life_event_notes: str | None = None
    cultural_context: str | None = None
    notes: str | None = None
    renewal_date: dt.date | None = None


class PersonPatch(BaseModel):
    name: str | None = None
    relationship_type: str | None = None
    priority: str | None = None
    contact_cadence_days: int | None = None
    last_contact_date: dt.date | None = None
    aum_usd: Decimal | None = None
    risk_level: str | None = None
    life_event_notes: str | None = None
    cultural_context: str | None = None
    notes: str | None = None
    renewal_date: dt.date | None = None

    @field_validator("risk_level", mode="before")
    @classmethod
    def normalize_risk_patch(cls, v: str | None) -> str | None:
        if v is None:
            return None
        s = str(v).lower()
        if s not in RISK_LEVELS:
            raise ValueError("risk_level must be green, amber, or red")
        return s


def _to_out(p: Person) -> PersonOut:
    return PersonOut(
        id=p.id,
        name=p.name,
        relationship_type=p.relationship_type,
        priority=p.priority,
        contact_cadence_days=p.contact_cadence_days,
        last_contact_date=p.last_contact_date,
        aum_usd=p.aum_usd,
        risk_level=p.risk_level,
        life_event_notes=p.life_event_notes,
        cultural_context=p.cultural_context,
        notes=p.notes,
        renewal_date=p.renewal_date,
        health=relationship_health(p),
    )


@router.get("", response_model=list[PersonOut])
async def list_people(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    risk_rank = case(
        (Person.risk_level == "red", 0),
        (Person.risk_level == "amber", 1),
        (Person.risk_level == "green", 2),
        else_=3,
    )
    r = await db.execute(
        select(Person)
        .where(Person.user_id == user.id)
        .order_by(
            risk_rank.asc(),
            Person.renewal_date.asc().nullslast(),
            Person.aum_usd.desc().nullslast(),
            Person.name.asc(),
        )
    )
    return [_to_out(p) for p in r.scalars().all()]


@router.post("", response_model=PersonOut)
async def create_person(
    body: PersonCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    p = Person(
        user_id=user.id,
        name=body.name.strip(),
        relationship_type=body.relationship_type,
        priority=body.priority,
        contact_cadence_days=body.contact_cadence_days,
        last_contact_date=body.last_contact_date,
        aum_usd=body.aum_usd,
        risk_level=body.risk_level,
        life_event_notes=body.life_event_notes,
        cultural_context=body.cultural_context,
        notes=body.notes,
        renewal_date=body.renewal_date,
    )
    db.add(p)
    await db.commit()
    await db.refresh(p)
    return _to_out(p)


@router.patch("/{person_id}", response_model=PersonOut)
async def patch_person(
    person_id: UUID,
    body: PersonPatch,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    r = await db.execute(select(Person).where(Person.id == person_id, Person.user_id == user.id))
    p = r.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="Person not found")
    data = body.model_dump(exclude_unset=True)
    if "name" in data and data["name"] is not None:
        data["name"] = data["name"].strip()
    for k, v in data.items():
        setattr(p, k, v)
    await db.commit()
    await db.refresh(p)
    return _to_out(p)


class InteractionOut(BaseModel):
    id: UUID
    person_id: UUID
    channel: str
    summary: str
    sentiment: str | None
    occurred_at: str


class InteractionCreateBody(BaseModel):
    summary: str
    channel: str = "web"
    sentiment: str | None = None


@router.get("/{person_id}/interactions", response_model=list[InteractionOut])
async def list_person_interactions(
    person_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    pr = await db.execute(select(Person).where(Person.id == person_id, Person.user_id == user.id))
    if not pr.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Person not found")
    r = await db.execute(
        select(Interaction)
        .where(Interaction.person_id == person_id, Interaction.user_id == user.id)
        .order_by(Interaction.occurred_at.desc())
    )
    rows = r.scalars().all()
    return [
        InteractionOut(
            id=i.id,
            person_id=i.person_id,
            channel=i.channel,
            summary=i.summary,
            sentiment=i.sentiment,
            occurred_at=i.occurred_at.isoformat(),
        )
        for i in rows
    ]


@router.post("/{person_id}/interactions", response_model=InteractionOut)
async def create_person_interaction(
    person_id: UUID,
    body: InteractionCreateBody,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    pr = await db.execute(select(Person).where(Person.id == person_id, Person.user_id == user.id))
    if not pr.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Person not found")
    row = Interaction(
        user_id=user.id,
        person_id=person_id,
        channel=body.channel,
        summary=body.summary,
        sentiment=body.sentiment,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return InteractionOut(
        id=row.id,
        person_id=row.person_id,
        channel=row.channel,
        summary=row.summary,
        sentiment=row.sentiment,
        occurred_at=row.occurred_at.isoformat(),
    )
