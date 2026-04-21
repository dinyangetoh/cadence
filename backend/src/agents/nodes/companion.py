from __future__ import annotations

from typing import Any
from uuid import UUID

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI

from agents.state import OrbitState, user_message
from shared.models_registry import ModelRegistry, parse_model_overrides


async def companion_node(state: OrbitState, config: RunnableConfig) -> dict[str, Any]:
    conf = config["configurable"]
    registry: ModelRegistry = conf["registry"]
    uid = UUID(state["user_id"])
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("companion", user_id=uid, overrides=overrides)
    model_id = resolved.model.replace("openai/", "")
    llm = ChatOpenAI(
        model=model_id,
        temperature=resolved.temperature,
        api_key=conf.get("openai_api_key") or None,
    )
    ctx = state.get("relationship_context", "")
    rs = (state.get("research_summary") or "").strip()
    if rs:
        ctx = f"{ctx}\n\nResearch summary (cite [n] from citations when relevant):\n{rs}"
    cites = state.get("research_citations") or []
    cite_block = ""
    if cites:
        cite_block = "\nCitations:\n" + "\n".join(
            f"[{i+1}] {c.get('title', '')} — {c.get('url', '')}" for i, c in enumerate(cites)
        )
    system = SystemMessage(
        content=(
            "You are SocialOrbit Companion — warm, concise, specific. "
            "Use the relationship context. 2-4 sentences unless user asks for more."
            f"\n\nContext:\n{ctx}{cite_block}"
        )
    )
    msg = state.get("incoming_message") or ""
    resp = await llm.ainvoke([system, HumanMessage(content=msg)])
    text = resp.content if isinstance(resp.content, str) else str(resp.content)
    return {
        "response": text,
        "messages": [user_message(msg), AIMessage(content=text)],
        "cost_usd": state.get("cost_usd", 0.0) + 0.0002,
    }
