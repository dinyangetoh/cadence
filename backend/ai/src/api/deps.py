from __future__ import annotations

from typing import Annotated
from uuid import UUID

import structlog
from fastapi import Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth.jwt import decode_access_token
from db.models import User
from db.session import get_db
from shared.valkey import ValkeyClient

COOKIE_ACCESS = "so_access_token"
COOKIE_REFRESH = "so_refresh_token"

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/token", auto_error=False)


def get_valkey(request: Request) -> ValkeyClient:
    return request.app.state.valkey


def _access_from_request(request: Request, bearer: str | None) -> str | None:
    if bearer:
        return bearer
    return request.cookies.get(COOKIE_ACCESS)


async def get_access_token_str(
    request: Request,
    bearer: Annotated[str | None, Depends(oauth2_scheme)],
) -> str:
    raw = _access_from_request(request, bearer)
    if not raw:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return raw


async def get_current_user(
    access: Annotated[str, Depends(get_access_token_str)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    try:
        payload = decode_access_token(access)
        sub = payload.get("sub")
        if not sub:
            raise ValueError("no sub")
        uid = UUID(sub)
    except Exception as e:
        raise HTTPException(status_code=401, detail="Invalid token") from e
    r = await db.execute(select(User).where(User.id == uid))
    user = r.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    structlog.contextvars.bind_contextvars(user_id=str(user.id))
    return user
