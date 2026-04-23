from __future__ import annotations

import datetime as dt
from typing import Any
from uuid import UUID

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from sqlalchemy import delete, select

from db.models import ResearchKb
from graph.state import CadenceState
from prompts.research import research_synthesizer_system
from shared.models_registry import ModelRegistry, parse_model_overrides
from shared.research_filters import (
    filter_citations,
    filter_search_results,
    keep_citation_for_query,
    summary_implies_no_grounded_info,
)
from shared.research_qdrant import (
    delete_user_url,
    qdrant_client,
    search_similar,
    upsert_chunk,
)
from engine.sse import emit
from shared.settings import get_settings
from shared.web_search import search_web


def _research_query(state: CadenceState) -> str:
    msg = (state.get("incoming_message") or "").strip()
    plan = state.get("execution_plan") or {}
    ctx = plan.get("contextNeeded") if isinstance(plan, dict) else None
    if isinstance(ctx, list) and ctx:
        extra = "; ".join(str(x) for x in ctx[:4])
        return f"{msg}\n\nFocus: {extra}" if msg else extra
    return msg


async def research_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    conf = config["configurable"]
    sse_run_id = (conf.get("sse_run_id") or "").strip()
    if sse_run_id:
        await emit(
            sse_run_id,
            "run_step",
            {
                "node": "research",
                "label": "Searching the web…",
                "phase": "started",
                "at": dt.datetime.now(dt.timezone.utc).isoformat(),
            },
        )
    registry: ModelRegistry = conf["registry"]
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("research", user_id=UUID(state["user_id"]), overrides=overrides)
    session = conf["db"]
    api_key = conf.get("openai_api_key") or None
    embed_model = registry.embedding_model().replace("openai/", "")
    q = _research_query(state)
    cost = state.get("cost_usd", 0.0) + 0.00005

    uid = UUID(state["user_id"])
    settings = get_settings()
    use_qdrant = bool((settings.qdrant_url or "").strip())
    qcoll = settings.qdrant_collection

    if api_key:
        try:
            results = await search_web(q[:500], max_results=5)
            results = filter_search_results(results, q)
            if results:
                embedder = OpenAIEmbeddings(model=embed_model, api_key=api_key)
                qc = qdrant_client(settings) if use_qdrant else None
                try:
                    for row in results:
                        url = row["url"][:1024]
                        title = row["title"][:512]
                        body = row["snippet"]
                        vec = await embedder.aembed_query(f"{title}\n{body}"[:8000])
                        if use_qdrant and qc is not None:
                            await delete_user_url(qc, qcoll, uid, url)
                            await upsert_chunk(
                                qc,
                                qcoll,
                                user_id=uid,
                                source_url=url,
                                topic=title[:255],
                                content=body[:65000],
                                citation_title=title,
                                vector=vec,
                            )
                        else:
                            await session.execute(
                                delete(ResearchKb).where(
                                    ResearchKb.user_id == uid,
                                    ResearchKb.source_url == url,
                                )
                            )
                            session.add(
                                ResearchKb(
                                    user_id=uid,
                                    topic=title[:255],
                                    content=body[:65000],
                                    embedding=vec,
                                    source_url=url,
                                    citation_title=title,
                                )
                            )
                    if not use_qdrant:
                        await session.flush()
                finally:
                    if qc is not None:
                        await qc.close()
                cost += 0.00008 * len(results)
        except Exception:
            pass

    if not api_key:
        return {
            "research_citations": [],
            "research_summary": "",
            "cost_usd": cost,
        }

    emb = OpenAIEmbeddings(model=embed_model, api_key=api_key)
    qv = await emb.aembed_query(q[:4000])
    if use_qdrant:
        qc = qdrant_client(settings)
        try:
            chunk_rows = await search_similar(qc, qcoll, user_id=uid, query_vector=qv, limit=8)
        finally:
            await qc.close()
        def _row_as_cite(c: dict[str, Any]) -> dict[str, Any]:
            return {
                "title": c.get("citation_title") or "",
                "url": c.get("source_url") or "",
                "snippet": (c.get("content") or "")[:400],
            }

        filtered_chunks = [c for c in chunk_rows if keep_citation_for_query(_row_as_cite(c), q)]
        cites = [_row_as_cite(c) for c in filtered_chunks]
        context = "\n\n".join(f"[{i+1}] {c.get('content') or ''}" for i, c in enumerate(filtered_chunks))
    else:
        stmt = (
            select(ResearchKb)
            .where(ResearchKb.user_id == uid)
            .order_by(ResearchKb.embedding.cosine_distance(qv))
            .limit(8)
        )
        r = await session.execute(stmt)
        rows = list(r.scalars().all())
        raw_cites = [{"title": c.citation_title, "url": c.source_url, "snippet": c.content[:400]} for c in rows]
        cites = filter_citations(raw_cites, q)
        by_url = {r.source_url: r for r in rows}
        kept_rows = [by_url[c["url"]] for c in cites if c.get("url") in by_url]
        context = "\n\n".join(f"[{i+1}] {c.content}" for i, c in enumerate(kept_rows))

    llm = ChatOpenAI(
        model=resolved.model.replace("openai/", ""),
        temperature=0.2,
        api_key=api_key,
    )
    system = SystemMessage(content=research_synthesizer_system(numbered_context=context))
    resp = await llm.ainvoke([system, HumanMessage(content=q[:4000])])
    summary = resp.content if isinstance(resp.content, str) else str(resp.content)
    summary = summary.strip()
    cost += 0.00025
    if summary_implies_no_grounded_info(summary):
        cites = []
    return {
        "research_citations": cites,
        "research_summary": summary,
        "cost_usd": cost,
    }
