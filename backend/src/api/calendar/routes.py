from __future__ import annotations

import json
import secrets
import urllib.parse
from typing import Annotated
from uuid import UUID

import structlog
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import get_current_user, get_valkey
from db.models import CalendarConnection, User
from db.session import get_db
from shared.calendar_tokens import seal_refresh_token
from shared.google_calendar import exchange_authorization_code
from shared.settings import get_settings

router = APIRouter(prefix="/calendar", tags=["calendar"])
log = structlog.get_logger()


class GoogleStartOut(BaseModel):
    url: str


@router.post("/google/start", response_model=GoogleStartOut)
async def google_oauth_start(
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
):
    s = get_settings()
    if not s.google_oauth_client_id or not s.google_oauth_client_secret:
        raise HTTPException(status_code=503, detail="Google Calendar OAuth is not configured")
    valkey = get_valkey(request)
    state = secrets.token_urlsafe(32)
    await valkey.set_json(f"cal_oauth:{state}", {"sub": str(user.id)}, ex=600)
    q = urllib.parse.urlencode(
        {
            "client_id": s.google_oauth_client_id,
            "redirect_uri": s.google_oauth_redirect_uri,
            "response_type": "code",
            "scope": "https://www.googleapis.com/auth/calendar.readonly",
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
    )
    return GoogleStartOut(url=f"https://accounts.google.com/o/oauth2/v2/auth?{q}")


@router.get("/google/callback")
async def google_oauth_callback(
    request: Request,
    code: str,
    state: str,
    db: AsyncSession = Depends(get_db),
):
    s = get_settings()
    valkey = get_valkey(request)
    raw = await valkey.get(f"cal_oauth:{state}")
    if not raw:
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth state")
    await valkey.delete(f"cal_oauth:{state}")
    try:
        payload = json.loads(raw)
        uid = UUID(payload["sub"])
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid OAuth state payload") from e

    try:
        tokens = await exchange_authorization_code(code=code, settings=s)
    except Exception:
        log.exception("google_token_exchange_failed")
        raise HTTPException(status_code=502, detail="Google token exchange failed") from None

    refresh = tokens.get("refresh_token")
    if not refresh:
        raise HTTPException(
            status_code=400,
            detail="No refresh token returned. Remove SocialOrbit from Google Account permissions and try again.",
        )

    sealed = seal_refresh_token(refresh, s)
    r = await db.execute(
        select(CalendarConnection).where(CalendarConnection.user_id == uid, CalendarConnection.provider == "google")
    )
    row = r.scalar_one_or_none()
    if row:
        row.refresh_token_encrypted = sealed
    else:
        db.add(CalendarConnection(user_id=uid, provider="google", refresh_token_encrypted=sealed))
    await db.commit()
    return RedirectResponse(s.calendar_oauth_success_redirect, status_code=302)
