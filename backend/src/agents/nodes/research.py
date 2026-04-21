from __future__ import annotations

from typing import Any
from uuid import UUID

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from sqlalchemy import select

from agents.state import OrbitState
from db.models import ResearchKb
from shared.models_registry import ModelRegistry, parse_model_overrides


async def research_node(state: OrbitState, config: RunnableConfig) -> dict[str, Any]:
    conf = config["configurable"]
    registry: ModelRegistry = conf["registry"]
    uid = UUID(state["user_id"])
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("research", user_id=uid, overrides=overrides)
    session = conf["db"]
    api_key = conf.get("openai_api_key") or None
    embed_model = registry.embedding_model().replace("openai/", "")
    q = state.get("incoming_message") or ""
    emb = OpenAIEmbeddings(model=embed_model, api_key=api_key)
    qv = await emb.aembed_query(q)
    stmt = (
        select(ResearchKb)
        .order_by(ResearchKb.embedding.cosine_distance(qv))
        .limit(5)
    )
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
            "Answer using ONLY the context. Add inline [n] citations matching chunk numbers. "
            "If context insufficient, say so honestly.\n\n" + context
        )
    )
    _ = await llm.ainvoke([system, q])
    return {
        "research_citations": cites,
        "cost_usd": state.get("cost_usd", 0.0) + 0.0003,
    }
