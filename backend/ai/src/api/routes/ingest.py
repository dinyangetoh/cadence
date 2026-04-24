from __future__ import annotations

import re
from uuid import UUID

import structlog
from fastapi import APIRouter, HTTPException
from langchain_openai import OpenAIEmbeddings
from pydantic import BaseModel, Field
from sqlalchemy import delete

from db.models import ResearchKb
from db.session import get_session_factory
from shared.research_qdrant import delete_user_url, qdrant_client, upsert_chunk
from shared.settings import get_settings

router = APIRouter(tags=["ingest"])
log = structlog.get_logger()

_CHUNK_SIZE = 1000
_CHUNK_OVERLAP = 150


class IngestBody(BaseModel):
    user_id: UUID
    content: str = Field(description="Raw text to embed and store in the research KB.")
    title: str = Field(default="Untitled", description="Document title used as citation label.")
    source_url: str = Field(default="", description="Original URL; auto-generated if omitted.")


class IngestResult(BaseModel):
    chunks_ingested: int
    title: str


def _chunk_text(text: str) -> list[str]:
    """Split text into overlapping chunks at paragraph boundaries."""
    text = text.strip()
    if not text:
        return []
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]
    chunks: list[str] = []
    current = ""
    for para in paragraphs:
        if len(current) + len(para) + 2 <= _CHUNK_SIZE:
            current = f"{current}\n\n{para}".strip()
        else:
            if current:
                chunks.append(current)
            if len(para) > _CHUNK_SIZE:
                for i in range(0, len(para), _CHUNK_SIZE - _CHUNK_OVERLAP):
                    chunks.append(para[i : i + _CHUNK_SIZE])
                current = ""
            else:
                current = para
    if current:
        chunks.append(current)
    return chunks


@router.post("/ingest", response_model=IngestResult)
async def ingest_document(body: IngestBody):
    s = get_settings()
    if not s.openai_api_key:
        raise HTTPException(status_code=503, detail="OpenAI key not configured.")

    uid = body.user_id
    title = (body.title or "Untitled").strip()[:255]
    source_url = (body.source_url or "").strip()[:1024] or f"manual://{uid}/{title}"

    chunks = _chunk_text(body.content)
    if not chunks:
        raise HTTPException(status_code=422, detail="No content after chunking.")

    embed_model = s.model_embedding.replace("openai/", "")
    embedder = OpenAIEmbeddings(model=embed_model, api_key=s.openai_api_key)
    use_qdrant = bool(s.qdrant_url.strip())
    qc = qdrant_client(s) if use_qdrant else None

    try:
        async with get_session_factory()() as session:
            for i, chunk in enumerate(chunks):
                vec = await embedder.aembed_query(chunk[:8000])
                chunk_url = f"{source_url}#chunk{i}"
                if use_qdrant and qc:
                    await delete_user_url(qc, s.qdrant_collection, uid, chunk_url)
                    await upsert_chunk(
                        qc,
                        s.qdrant_collection,
                        user_id=uid,
                        source_url=chunk_url,
                        topic=title,
                        content=chunk,
                        citation_title=title,
                        vector=vec,
                    )
                else:
                    await session.execute(
                        delete(ResearchKb).where(
                            ResearchKb.user_id == uid,
                            ResearchKb.source_url == chunk_url,
                        )
                    )
                    session.add(
                        ResearchKb(
                            user_id=uid,
                            topic=title,
                            content=chunk[:65000],
                            embedding=vec,
                            source_url=chunk_url,
                            citation_title=title,
                        )
                    )
            if not use_qdrant:
                await session.commit()
    finally:
        if qc:
            await qc.close()

    log.info("document_ingested", user_id=str(uid), title=title, chunks=len(chunks))
    return IngestResult(chunks_ingested=len(chunks), title=title)
