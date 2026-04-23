from __future__ import annotations

import httpx

from shared.settings import get_settings


async def download_voice_file(*, file_id: str) -> tuple[bytes, str]:
    s = get_settings()
    if not s.telegram_bot_token:
        raise RuntimeError("telegram_not_configured")
    base = f"https://api.telegram.org/bot{s.telegram_bot_token}"
    async with httpx.AsyncClient(timeout=60.0) as client:
        gr = await client.get(f"{base}/getFile", params={"file_id": file_id})
        gr.raise_for_status()
        data = gr.json()
        if not data.get("ok") or not data.get("result"):
            raise RuntimeError("getFile_failed")
        path = data["result"]["file_path"]
        suffix = path.rsplit(".", 1)[-1] if "." in path else "oga"
        fr = await client.get(f"https://api.telegram.org/file/bot{s.telegram_bot_token}/{path}")
        fr.raise_for_status()
        return fr.content, f"voice.{suffix}"


async def send_message(
    *,
    chat_id: int,
    text: str,
    parse_mode: str | None = None,
    reply_markup: dict | None = None,
) -> None:
    s = get_settings()
    if not s.telegram_bot_token:
        return
    url = f"https://api.telegram.org/bot{s.telegram_bot_token}/sendMessage"
    payload: dict = {"chat_id": chat_id, "text": text[:4096]}
    if parse_mode:
        payload["parse_mode"] = parse_mode
    if reply_markup:
        payload["reply_markup"] = reply_markup
    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.post(url, json=payload)
        r.raise_for_status()


async def answer_callback_query(*, callback_query_id: str, text: str | None = None) -> None:
    s = get_settings()
    if not s.telegram_bot_token:
        return
    url = f"https://api.telegram.org/bot{s.telegram_bot_token}/answerCallbackQuery"
    body: dict = {"callback_query_id": callback_query_id}
    if text:
        body["text"] = text[:200]
    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.post(url, json=body)
        r.raise_for_status()
