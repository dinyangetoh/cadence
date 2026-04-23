from __future__ import annotations

import asyncio
from typing import Any

import httpx
import structlog

from shared.settings import Settings, get_settings

log = structlog.get_logger()


async def tavily_search(query: str, *, api_key: str, max_results: int = 5) -> list[dict[str, Any]]:
    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.post(
            "https://api.tavily.com/search",
            json={
                "api_key": api_key,
                "query": query,
                "max_results": max_results,
                "include_answer": False,
            },
        )
        r.raise_for_status()
        data = r.json()
    out: list[dict[str, Any]] = []
    for row in data.get("results") or []:
        url = row.get("url") or ""
        title = (row.get("title") or "").strip() or url
        content = (row.get("content") or row.get("snippet") or "").strip()
        if url and content:
            out.append({"title": title, "url": url, "snippet": content[:8000]})
    return out


def _ddg_sync(query: str, max_results: int) -> list[dict[str, Any]]:
    try:
        from duckduckgo_search import DDGS
    except ImportError:
        log.warning("duckduckgo_search_missing")
        return []
    out: list[dict[str, Any]] = []
    with DDGS() as ddgs:
        for row in ddgs.text(query, max_results=max_results):
            url = row.get("href") or ""
            title = (row.get("title") or "").strip() or url
            body = (row.get("body") or "").strip()
            if url and body:
                out.append({"title": title, "url": url, "snippet": body[:8000]})
    return out


async def duckduckgo_search(query: str, max_results: int = 5) -> list[dict[str, Any]]:
    return await asyncio.to_thread(_ddg_sync, query, max_results)


async def search_web(query: str, *, settings: Settings | None = None, max_results: int = 5) -> list[dict[str, Any]]:
    s = settings or get_settings()
    q = query.strip()
    if not q:
        return []
    if s.tavily_api_key.strip():
        try:
            return await tavily_search(q, api_key=s.tavily_api_key.strip(), max_results=max_results)
        except Exception:
            log.exception("tavily_search_failed")
    return await duckduckgo_search(q, max_results=max_results)
