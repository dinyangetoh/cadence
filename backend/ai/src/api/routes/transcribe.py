from __future__ import annotations

from typing import Annotated

import structlog
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel

from api.deps import get_current_user
from db.models import User
from shared.settings import get_settings
from shared.transcription import MAX_VOICE_BYTES, transcribe_audio_bytes

router = APIRouter(prefix="/transcribe", tags=["transcribe"])
log = structlog.get_logger()


class TranscribeOut(BaseModel):
    transcript: str


@router.post("", response_model=TranscribeOut)
async def transcribe_voice(
    user: Annotated[User, Depends(get_current_user)],
    file: Annotated[UploadFile, File(description="Audio file (e.g. ogg, mp3, wav)")],
):
    s = get_settings()
    if not s.openai_api_key:
        raise HTTPException(status_code=503, detail="Transcription not configured")
    raw = await file.read()
    if len(raw) > MAX_VOICE_BYTES:
        raise HTTPException(status_code=413, detail="File too large")
    name = file.filename or "audio.ogg"
    try:
        text = await transcribe_audio_bytes(audio_bytes=raw, api_key=s.openai_api_key, filename=name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception:
        log.exception("transcribe_failed", user_id=str(user.id))
        raise HTTPException(status_code=502, detail="Transcription failed") from None
    return TranscribeOut(transcript=text)
