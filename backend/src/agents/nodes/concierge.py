from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI

from agents.state import ExecutionPlanDict, OrbitState
from shared.models_registry import ModelRegistry, parse_model_overrides


async def concierge_node(state: OrbitState, config: RunnableConfig) -> dict[str, Any]:
    conf = config.get("configurable", {})
    registry: ModelRegistry = conf.get("registry")
    user_id = UUID(state["user_id"])
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("concierge", user_id=user_id, overrides=overrides)
    llm = ChatOpenAI(
        model=resolved.model.replace("openai/", ""),
        temperature=resolved.temperature,
        api_key=conf.get("openai_api_key") or None,
    )
    system = SystemMessage(
        content=(
            "You are the Concierge planner. Output ONLY valid JSON with keys: "
            "primaryIntent (string), agentsRequired (array of: memory, companion, intelligence, research), "
            "sequence (ordered agent names), contextNeeded (strings), reasoning (string explaining the plan)."
        )
    )
    human_text = state.get("incoming_message") or ""
    resp = await llm.ainvoke([system, human_text])
    raw = resp.content if isinstance(resp.content, str) else str(resp.content)
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        data = {
            "primaryIntent": "chat",
            "agentsRequired": ["memory", "companion"],
            "sequence": ["memory", "companion"],
            "contextNeeded": [],
            "reasoning": raw[:500],
        }
    plan: ExecutionPlanDict = {
        "primaryIntent": str(data.get("primaryIntent", "chat")),
        "agentsRequired": list(data.get("agentsRequired", ["memory", "companion"])),
        "sequence": list(data.get("sequence", ["memory", "companion"])),
        "contextNeeded": list(data.get("contextNeeded", [])),
        "reasoning": str(data.get("reasoning", "")),
    }
    needs_research = "research" in plan["agentsRequired"] or "research" in plan["sequence"]
    return {
        "execution_plan": plan,
        "needs_research": needs_research,
        "cost_usd": state.get("cost_usd", 0.0) + 0.0001,
    }
