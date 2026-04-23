from __future__ import annotations

import datetime as dt
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_current_user
from db.models import Commitment, User
from db.session import get_db

router = APIRouter(prefix="/commitments", tags=["commitments"])


class CommitmentOut(BaseModel):
    id: UUID
    title: str
    type: str
    priority: str
    due_date: dt.date | None
    status: str
    notes: str | None


class CommitmentCreate(BaseModel):
    title: str
    type: str = "personal"
    priority: str = "medium"
    due_date: dt.date | None = None
    notes: str | None = None


class CommitmentPatch(BaseModel):
    title: str | None = None
    type: str | None = None
    priority: str | None = None
    due_date: dt.date | None = None
    status: str | None = None
    notes: str | None = None


def _to_out(c: Commitment) -> CommitmentOut:
    return CommitmentOut(
        id=c.id,
        title=c.title,
        type=c.type,
        priority=c.priority,
        due_date=c.due_date,
        status=c.status,
        notes=c.notes,
    )


@router.get("", response_model=list[CommitmentOut])
async def list_commitments(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,
):
    q = select(Commitment).where(Commitment.user_id == user.id)
    if status_filter:
        q = q.where(Commitment.status == status_filter)
    q = q.order_by(Commitment.due_date.asc().nullslast(), Commitment.title.asc())
    r = await db.execute(q)
    return [_to_out(c) for c in r.scalars().all()]


@router.post("", response_model=CommitmentOut)
async def create_commitment(
    body: CommitmentCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    c = Commitment(
        user_id=user.id,
        title=body.title.strip(),
        type=body.type,
        priority=body.priority,
        due_date=body.due_date,
        notes=body.notes,
    )
    db.add(c)
    await db.commit()
    await db.refresh(c)
    return _to_out(c)


@router.patch("/{commitment_id}", response_model=CommitmentOut)
async def patch_commitment(
    commitment_id: UUID,
    body: CommitmentPatch,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    r = await db.execute(
        select(Commitment).where(Commitment.id == commitment_id, Commitment.user_id == user.id)
    )
    c = r.scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Commitment not found")
    data = body.model_dump(exclude_unset=True)
    if "title" in data and data["title"] is not None:
        data["title"] = data["title"].strip()
    for k, v in data.items():
        setattr(c, k, v)
    await db.commit()
    await db.refresh(c)
    return _to_out(c)
