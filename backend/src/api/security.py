from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from uuid import UUID

from shared.settings import get_settings


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(s: str) -> bytes:
    pad = 4 - len(s) % 4
    if pad != 4:
        s += "=" * pad
    return base64.urlsafe_b64decode(s.encode())


def _sign_hs256(payload: dict, secret: bytes) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    h = _b64url(json.dumps(header, separators=(",", ":")).encode())
    p = _b64url(json.dumps(payload, separators=(",", ":")).encode())
    msg = f"{h}.{p}".encode()
    sig = hmac.new(secret, msg, hashlib.sha256).digest()
    return f"{h}.{p}.{_b64url(sig)}"


def create_access_token(user_id: UUID) -> str:
    s = get_settings()
    now = int(time.time())
    payload = {
        "sub": str(user_id),
        "iss": s.jwt_issuer,
        "iat": now,
        "exp": now + s.access_token_expire_minutes * 60,
    }
    secret = s.jwt_secret.encode()
    return _sign_hs256(payload, secret)


def create_refresh_token(user_id: UUID, jti: str) -> str:
    s = get_settings()
    now = int(time.time())
    payload = {
        "sub": str(user_id),
        "jti": jti,
        "iss": s.jwt_issuer,
        "iat": now,
        "exp": now + s.refresh_token_expire_days * 86400,
        "typ": "refresh",
    }
    secret = s.jwt_secret.encode()
    return _sign_hs256(payload, secret)


def decode_access_token(token: str) -> dict:
    s = get_settings()
    secret = s.jwt_secret.encode()
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("bad token")
    msg = f"{parts[0]}.{parts[1]}".encode()
    sig = _b64url_decode(parts[2])
    expected = hmac.new(secret, msg, hashlib.sha256).digest()
    if not hmac.compare_digest(sig, expected):
        raise ValueError("bad sig")
    payload = json.loads(_b64url_decode(parts[1]).decode())
    if payload.get("exp", 0) < int(time.time()):
        raise ValueError("expired")
    if payload.get("typ") == "refresh":
        raise ValueError("wrong token type")
    return payload


def decode_refresh_token(token: str) -> dict:
    s = get_settings()
    secret = s.jwt_secret.encode()
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("bad token")
    msg = f"{parts[0]}.{parts[1]}".encode()
    sig = _b64url_decode(parts[2])
    expected = hmac.new(secret, msg, hashlib.sha256).digest()
    if not hmac.compare_digest(sig, expected):
        raise ValueError("bad sig")
    payload = json.loads(_b64url_decode(parts[1]).decode())
    if payload.get("typ") != "refresh":
        raise ValueError("not refresh")
    if payload.get("exp", 0) < int(time.time()):
        raise ValueError("expired")
    return payload
