from __future__ import annotations

import secrets
from uuid import UUID

import structlog
from argon2 import PasswordHasher
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_valkey
from api.security import create_access_token, create_refresh_token, decode_refresh_token
from db.models import User, UserSettings
from db.session import get_db

router = APIRouter(prefix="/auth", tags=["auth"])
log = structlog.get_logger()
ph = PasswordHasher()


class SignupBody(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshBody(BaseModel):
    refresh_token: str


@router.post("/signup", response_model=TokenOut)
async def signup(body: SignupBody, db: AsyncSession = Depends(get_db)):
    exists = await db.execute(select(User).where(User.email == body.email))
    if exists.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(email=body.email, password_hash=ph.hash(body.password))
    db.add(user)
    await db.flush()
    db.add(UserSettings(user_id=user.id))
    await db.commit()
    await db.refresh(user)
    jti = secrets.token_urlsafe(16)
    return TokenOut(
        access_token=create_access_token(user.id),
        refresh_token=create_refresh_token(user.id, jti),
    )


@router.post("/token", response_model=TokenOut)
async def token(
    request: Request,
    form: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    valkey = get_valkey(request)
    r = await db.execute(select(User).where(User.email == form.username))
    user = r.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid credentials")
    try:
        ph.verify(user.password_hash, form.password)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid credentials")
    jti = secrets.token_urlsafe(16)
    await valkey.connect()
    await valkey.raw.sadd(f"refresh:{user.id}", jti)
    await valkey.raw.expire(f"refresh:{user.id}", 7 * 86400)
    return TokenOut(
        access_token=create_access_token(user.id),
        refresh_token=create_refresh_token(user.id, jti),
    )


@router.post("/refresh", response_model=TokenOut)
async def refresh_token_route(
    body: RefreshBody,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    valkey = get_valkey(request)
    try:
        payload = decode_refresh_token(body.refresh_token)
        uid = UUID(payload["sub"])
        jti = payload["jti"]
    except Exception as e:
        raise HTTPException(status_code=401, detail="Invalid refresh token") from e
    await valkey.connect()
    ok = await valkey.raw.sismember(f"refresh:{uid}", jti)
    if not ok:
        raise HTTPException(status_code=401, detail="Refresh revoked")
    await valkey.raw.srem(f"refresh:{uid}", jti)
    new_jti = secrets.token_urlsafe(16)
    await valkey.raw.sadd(f"refresh:{uid}", new_jti)
    await valkey.raw.expire(f"refresh:{uid}", 7 * 86400)
    return TokenOut(
        access_token=create_access_token(uid),
        refresh_token=create_refresh_token(uid, new_jti),
    )
