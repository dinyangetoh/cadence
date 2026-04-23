from __future__ import annotations

import hashlib
from typing import Any
from uuid import UUID

from qdrant_client import AsyncQdrantClient
from qdrant_client.models import Distance, FieldCondition, Filter, MatchValue, PointStruct, VectorParams

from shared.settings import Settings


def _point_id(user_id: UUID, source_url: str) -> int:
    h = hashlib.sha256(f"{user_id}:{source_url}".encode()).digest()
    return int.from_bytes(h[:8], "big", signed=False)


async def ensure_collection(client: AsyncQdrantClient, collection: str, vector_size: int) -> None:
    cols = await client.get_collections()
    names = {c.name for c in cols.collections}
    if collection in names:
        return
    await client.create_collection(
        collection_name=collection,
        vectors_config=VectorParams(size=vector_size, distance=Distance.COSINE),
    )


async def delete_user_url(client: AsyncQdrantClient, collection: str, user_id: UUID, source_url: str) -> None:
    flt = Filter(
        must=[
            FieldCondition(key="user_id", match=MatchValue(value=str(user_id))),
            FieldCondition(key="source_url", match=MatchValue(value=source_url)),
        ]
    )
    await client.delete(collection_name=collection, points_selector=flt)


async def upsert_chunk(
    client: AsyncQdrantClient,
    collection: str,
    *,
    user_id: UUID,
    source_url: str,
    topic: str,
    content: str,
    citation_title: str,
    vector: list[float],
) -> None:
    await ensure_collection(client, collection, len(vector))
    pid = _point_id(user_id, source_url)
    await client.upsert(
        collection_name=collection,
        points=[
            PointStruct(
                id=pid,
                vector=vector,
                payload={
                    "user_id": str(user_id),
                    "source_url": source_url,
                    "topic": topic,
                    "content": content,
                    "citation_title": citation_title,
                },
            )
        ],
    )


async def search_similar(
    client: AsyncQdrantClient,
    collection: str,
    *,
    user_id: UUID,
    query_vector: list[float],
    limit: int,
) -> list[dict[str, Any]]:
    hits = await client.query_points(
        collection_name=collection,
        query=query_vector,
        query_filter=Filter(must=[FieldCondition(key="user_id", match=MatchValue(value=str(user_id)))]),
        limit=limit,
        with_payload=True,
    )
    out: list[dict[str, Any]] = []
    for p in hits.points:
        pl = p.payload or {}
        out.append(
            {
                "citation_title": pl.get("citation_title") or pl.get("topic") or "",
                "source_url": pl.get("source_url") or "",
                "content": pl.get("content") or "",
            }
        )
    return out


def qdrant_client(settings: Settings) -> AsyncQdrantClient:
    url = (settings.qdrant_url or "").strip()
    key = (settings.qdrant_api_key or "").strip()
    return AsyncQdrantClient(url=url, api_key=key or None)
