from __future__ import annotations

from typing import Any
from uuid import UUID

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from sqlalchemy import delete, select

from agents.state import OrbitState
from db.models import ResearchKb
from shared.models_registry import ModelRegistry, parse_model_overrides
from shared.web_search import search_web


def _research_query(state: OrbitState) -> str:
    msg = (state.get("incoming_message") or "").strip()
    plan = state.get("execution_plan") or {}
    ctx = plan.get("contextNeeded") if isinstance(plan, dict) else None
    if isinstance(ctx, list) and ctx:
        extra = "; ".join(str(x) for x in ctx[:4])
        return f"{msg}\n\nFocus: {extra}" if msg else extra
    return msg


async def research_node(state: OrbitState, config: RunnableConfig) -> dict[str, Any]:
    conf = config["configurable"]
    registry: ModelRegistry = conf["registry"]
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("research", user_id=UUID(state["user_id"]), overrides=overrides)
    session = conf["db"]
    api_key = conf.get("openai_api_key") or None
    embed_model = registry.embedding_model().replace("openai/", "")
    q = _research_query(state)
    cost = state.get("cost_usd", 0.0) + 0.00005

    if api_key:
        try:
            results = await search_web(q[:500], max_results=5)
            if results:
                embedder = OpenAIEmbeddings(model=embed_model, api_key=api_key)
                for row in results:
                    url = row["url"][:1024]
                    title = row["title"][:512]
                    body = row["snippet"]
                    await session.execute(delete(ResearchKb).where(ResearchKb.source_url == url))
                    vec = await embedder.aembed_query(f"{title}\n{body}"[:8000])
                    session.add(
                        ResearchKb(
                            topic=title[:255],
                            content=body[:65000],
                            embedding=vec,
                            source_url=url,
                            citation_title=title,
                        )
                    )
                await session.flush()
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
    stmt = select(ResearchKb).order_by(ResearchKb.embedding.cosine_distance(qv)).limit(8)
    r = await session.execute(stmt)
    chunks = list(r.scalars().all())
    cites = [{"title": c.citation_title, "url": c.source_url, "snippet": c.content[:400]} for c in chunks]
    context = "\n\n".join(f"[{i+1}] {c.content}" for i, c in enumerate(chunks))
    llm = ChatOpenAI(
        model=resolved.model.replace("openai/", ""),
        temperature=0.2,
        api_key=api_key,
    )
    system = SystemMessage(
        content=(
            "You are the SocialOrbit research synthesizer. Answer using ONLY the numbered context. "
            "Use inline [n] citations. If context is insufficient, say so briefly.\n\n" + context
        )
    )
    resp = await llm.ainvoke([system, HumanMessage(content=q[:4000])])
    summary = resp.content if isinstance(resp.content, str) else str(resp.content)
    cost += 0.00025
    return {
        "research_citations": cites,
        "research_summary": summary.strip(),
        "cost_usd": cost,
    }
