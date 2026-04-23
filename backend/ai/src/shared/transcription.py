from __future__ import annotations

import io

import structlog

log = structlog.get_logger()

MAX_VOICE_BYTES = 25 * 1024 * 1024


async def transcribe_audio_bytes(*, audio_bytes: bytes, api_key: str, filename: str = "audio.ogg") -> str:
    if len(audio_bytes) > MAX_VOICE_BYTES:
        raise ValueError("audio_too_large")
    if not api_key:
        raise ValueError("missing_api_key")
    try:
        from openai import AsyncOpenAI
    except ImportError:
        log.error("openai_sdk_missing")
        raise
    client = AsyncOpenAI(api_key=api_key)
    bio = io.BytesIO(audio_bytes)
    bio.name = filename
    tr = await client.audio.transcriptions.create(model="whisper-1", file=bio)
    text = (tr.text or "").strip()
    return text
