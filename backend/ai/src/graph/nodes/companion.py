from __future__ import annotations

from typing import Any
from uuid import UUID

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI

from graph.state import CadenceState, user_message
from prompts.companion import companion_system
from shared.models_registry import ModelRegistry, parse_model_overrides


async def companion_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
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
    rev = (state.get("revision_hint") or "").strip()
    base = companion_system(context_block=ctx, cite_block=cite_block)
    if rev:
        base = f"{base}\n\nQuality review asked for this revision: {rev}"
    system = SystemMessage(content=base)
    msg = state.get("incoming_message") or ""
    history = list(state.get("messages") or [])
    if rev:
        invoke_msgs = [
            system,
            *history,
            HumanMessage(content="Revise your previous assistant reply using the quality note above."),
        ]
        resp = await llm.ainvoke(invoke_msgs)
        text = resp.content if isinstance(resp.content, str) else str(resp.content)
        return {
            "response": text,
            "from_companion_chain": True,
            "messages": [AIMessage(content=text)],
            "cost_usd": state.get("cost_usd", 0.0) + 0.0002,
        }
    invoke_msgs = [system, *history, HumanMessage(content=msg)] if history else [system, HumanMessage(content=msg)]
    resp = await llm.ainvoke(invoke_msgs)
    text = resp.content if isinstance(resp.content, str) else str(resp.content)
    return {
        "response": text,
        "from_companion_chain": True,
        "messages": [user_message(msg), AIMessage(content=text)],
        "cost_usd": state.get("cost_usd", 0.0) + 0.0002,
    }
