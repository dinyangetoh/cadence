from __future__ import annotations

import httpx

from shared.settings import get_settings


async def send_message(*, chat_id: int, text: str, parse_mode: str | None = None) -> None:
    s = get_settings()
    if not s.telegram_bot_token:
        return
    url = f"https://api.telegram.org/bot{s.telegram_bot_token}/sendMessage"
    payload: dict = {"chat_id": chat_id, "text": text[:4096]}
    if parse_mode:
        payload["parse_mode"] = parse_mode
    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.post(url, json=payload)
        r.raise_for_status()
