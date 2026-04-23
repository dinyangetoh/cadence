from __future__ import annotations

import datetime as dt
from typing import Any
from uuid import UUID

import httpx
import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models import CalendarConnection
from shared.calendar_tokens import reveal_refresh_token
from shared.settings import Settings, get_settings

log = structlog.get_logger()


async def exchange_authorization_code(
    *,
    code: str,
    settings: Settings | None = None,
) -> dict[str, Any]:
    s = settings or get_settings()
    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": s.google_oauth_client_id,
                "client_secret": s.google_oauth_client_secret,
                "redirect_uri": s.google_oauth_redirect_uri,
                "grant_type": "authorization_code",
            },
        )
        r.raise_for_status()
        return r.json()


async def refresh_access_token(*, refresh_token: str, settings: Settings | None = None) -> str:
    s = settings or get_settings()
    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "refresh_token": refresh_token,
                "client_id": s.google_oauth_client_id,
                "client_secret": s.google_oauth_client_secret,
                "grant_type": "refresh_token",
            },
        )
        r.raise_for_status()
        data = r.json()
        return str(data["access_token"])


async def fetch_calendar_events(
    access_token: str,
    *,
    time_min: dt.datetime,
    time_max: dt.datetime,
) -> list[dict[str, Any]]:
    params = {
        "timeMin": time_min.isoformat(),
        "timeMax": time_max.isoformat(),
        "singleEvents": "true",
        "orderBy": "startTime",
        "maxResults": "25",
    }
    headers = {"Authorization": f"Bearer {access_token}"}
    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.get(
            "https://www.googleapis.com/calendar/v3/calendars/primary/events",
            params=params,
            headers=headers,
        )
        if r.status_code == 401:
            return []
        r.raise_for_status()
        items = r.json().get("items") or []
    out: list[dict[str, Any]] = []
    for it in items:
        start = it.get("start", {})
        sval = start.get("dateTime") or start.get("date") or ""
        out.append({"summary": it.get("summary", "(no title)"), "start": sval})
    return out


async def build_calendar_snapshot(
    session: AsyncSession,
    user_id: UUID,
    *,
    settings: Settings | None = None,
) -> dict[str, Any]:
    s = settings or get_settings()
    r = await session.execute(
        select(CalendarConnection).where(CalendarConnection.user_id == user_id, CalendarConnection.provider == "google")
    )
    row = r.scalar_one_or_none()
    if not row or not row.refresh_token_encrypted:
        return {"connected": False, "events": [], "note": "Calendar not connected."}

    try:
        rt = reveal_refresh_token(row.refresh_token_encrypted, s)
        access = await refresh_access_token(refresh_token=rt, settings=s)
        now = dt.datetime.now(dt.UTC)
        end = now + dt.timedelta(days=7)
        events = await fetch_calendar_events(access, time_min=now, time_max=end)
        return {"connected": True, "events": events, "window_days": 7}
    except Exception:
        log.exception("calendar_snapshot_failed", user_id=str(user_id))
        return {"connected": True, "events": [], "note": "Could not load events (token or API error)."}
