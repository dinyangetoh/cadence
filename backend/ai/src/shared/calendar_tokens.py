from __future__ import annotations

from cryptography.fernet import Fernet, InvalidToken

from shared.settings import Settings


def seal_refresh_token(plain: str, settings: Settings) -> str:
    key = settings.calendar_fernet_key.strip()
    if not key:
        return plain
    f = Fernet(key.encode())
    return f.encrypt(plain.encode()).decode()


def reveal_refresh_token(stored: str, settings: Settings) -> str:
    key = settings.calendar_fernet_key.strip()
    if not key:
        return stored
    f = Fernet(key.encode())
    try:
        return f.decrypt(stored.encode()).decode()
    except InvalidToken:
        return stored
