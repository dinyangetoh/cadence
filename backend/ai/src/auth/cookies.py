from __future__ import annotations

from fastapi import Response

from api.deps import COOKIE_ACCESS, COOKIE_REFRESH
from shared.settings import get_settings


def _cookie_flags() -> tuple[bool, str]:
    s = get_settings()
    secure = s.auth_cookie_secure or s.env == "production"
    raw = (s.auth_cookie_samesite or "lax").lower()
    same = "none" if raw == "none" else ("strict" if raw == "strict" else "lax")
    return secure, same


def set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
    s = get_settings()
    secure, same = _cookie_flags()
    response.set_cookie(
        COOKIE_ACCESS,
        access_token,
        max_age=s.access_token_expire_minutes * 60,
        httponly=True,
        secure=secure,
        samesite=same,  # type: ignore[arg-type]
        path="/",
    )
    response.set_cookie(
        COOKIE_REFRESH,
        refresh_token,
        max_age=s.refresh_token_expire_days * 86400,
        httponly=True,
        secure=secure,
        samesite=same,  # type: ignore[arg-type]
        path="/",
    )


def clear_auth_cookies(response: Response) -> None:
    secure, same = _cookie_flags()
    response.delete_cookie(
        COOKIE_ACCESS, path="/", secure=secure, samesite=same  # type: ignore[arg-type]
    )
    response.delete_cookie(
        COOKIE_REFRESH, path="/", secure=secure, samesite=same  # type: ignore[arg-type]
    )
