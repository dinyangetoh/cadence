from __future__ import annotations

import datetime as dt
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_current_user
from db.models import DailyBrief, User
from db.session import get_db

router = APIRouter(prefix="/briefs", tags=["briefs"])


class BriefTodayOut(BaseModel):
    has_brief: bool
    day: dt.date | None = None
    body: str | None = None


class BriefRecentItem(BaseModel):
    day: dt.date
    body: str
    created_at: str


@router.get("/today", response_model=BriefTodayOut)
async def brief_today(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    today = dt.date.today()
    r = await db.execute(select(DailyBrief).where(DailyBrief.user_id == user.id, DailyBrief.day == today))
    row = r.scalar_one_or_none()
    if not row:
        return BriefTodayOut(has_brief=False)
    return BriefTodayOut(has_brief=True, day=row.day, body=row.body)


@router.get("/recent", response_model=list[BriefRecentItem])
async def brief_recent(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = 7,
):
    lim = min(max(limit, 1), 30)
    r = await db.execute(
        select(DailyBrief)
        .where(DailyBrief.user_id == user.id)
        .order_by(DailyBrief.day.desc())
        .limit(lim)
    )
    rows = r.scalars().all()
    return [
        BriefRecentItem(day=b.day, body=b.body, created_at=b.created_at.isoformat()) for b in rows
    ]
