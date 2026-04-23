from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_current_user
from db.models import User, UserSettings
from db.session import get_db

router = APIRouter(prefix="/settings", tags=["settings"])


class ModelOverridesOut(BaseModel):
    model_overrides: dict[str, Any]


class ModelOverridesPatch(BaseModel):
    model_overrides: dict[str, Any]


@router.get("/models", response_model=ModelOverridesOut)
async def get_model_overrides(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    r = await db.execute(select(UserSettings).where(UserSettings.user_id == user.id))
    row = r.scalar_one_or_none()
    if not row:
        return ModelOverridesOut(model_overrides={})
    return ModelOverridesOut(model_overrides=dict(row.model_overrides or {}))


@router.patch("/models", response_model=ModelOverridesOut)
async def patch_model_overrides(
    body: ModelOverridesPatch,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    r = await db.execute(select(UserSettings).where(UserSettings.user_id == user.id))
    row = r.scalar_one_or_none()
    merged = {**(dict(row.model_overrides) if row else {}), **body.model_overrides}
    if not row:
        row = UserSettings(user_id=user.id, model_overrides=merged)
        db.add(row)
    else:
        row.model_overrides = merged
    await db.commit()
    await db.refresh(row)
    return ModelOverridesOut(model_overrides=dict(row.model_overrides or {}))
