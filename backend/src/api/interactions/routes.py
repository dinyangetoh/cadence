from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_current_user
from db.models import Interaction, Person, User
from db.session import get_db

router = APIRouter(prefix="/interactions", tags=["interactions"])


class InteractionOut(BaseModel):
    id: UUID
    person_id: UUID
    channel: str
    summary: str
    sentiment: str | None
    occurred_at: str


class InteractionCreate(BaseModel):
    person_id: UUID
    summary: str
    channel: str = "web"
    sentiment: str | None = None


@router.get("", response_model=list[InteractionOut])
async def list_interactions(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    person_id: UUID | None = Query(default=None),
):
    q = select(Interaction).where(Interaction.user_id == user.id)
    if person_id is not None:
        pr = await db.execute(select(Person).where(Person.id == person_id, Person.user_id == user.id))
        if not pr.scalar_one_or_none():
            raise HTTPException(status_code=404, detail="Person not found")
        q = q.where(Interaction.person_id == person_id)
    q = q.order_by(Interaction.occurred_at.desc()).limit(200)
    r = await db.execute(q)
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


@router.post("", response_model=InteractionOut)
async def create_interaction(
    body: InteractionCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    pr = await db.execute(select(Person).where(Person.id == body.person_id, Person.user_id == user.id))
    if not pr.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Person not found")
    row = Interaction(
        user_id=user.id,
        person_id=body.person_id,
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
