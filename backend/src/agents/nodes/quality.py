from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI

from agents.state import OrbitState
from shared.models_registry import ModelRegistry, parse_model_overrides


async def quality_node(state: OrbitState, config: RunnableConfig) -> dict[str, Any]:
    resp_text = state.get("response")
    if not resp_text:
        return {}
    conf = config["configurable"]
    registry: ModelRegistry = conf["registry"]
    uid = UUID(state["user_id"])
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("quality", user_id=uid, overrides=overrides)
    llm = ChatOpenAI(
        model=resolved.model.replace("openai/", ""),
        temperature=resolved.temperature,
        api_key=conf.get("openai_api_key") or None,
    )
    system = SystemMessage(
        content=(
            "Score the assistant reply 0-10 on warmth, specificity, grounding, brevity. "
            'Return JSON only: {"score": number, "revision_hint": string or null}'
        )
    )
    out = await llm.ainvoke([system, resp_text])
    raw = out.content if isinstance(out.content, str) else str(out.content)
    try:
        data = json.loads(raw)
        score = float(data.get("score", 7))
        hint = data.get("revision_hint")
    except (json.JSONDecodeError, TypeError, ValueError):
        score = 7.5
        hint = None
    new_response = resp_text
    if score < 7.0 and hint and state.get("channel") not in ("cron_brief", "cron_nudge"):
        rev = ChatOpenAI(
            model=resolved.model.replace("openai/", ""),
            temperature=0.4,
            api_key=conf.get("openai_api_key") or None,
        )
        r2 = await rev.ainvoke(
            [
                SystemMessage(content=f"Revise this reply briefly. Hint: {hint}"),
                resp_text,
            ]
        )
        new_response = r2.content if isinstance(r2.content, str) else str(r2.content)
        score = min(10.0, score + 1.0)
    return {
        "response": new_response,
        "quality_score": score,
        "cost_usd": state.get("cost_usd", 0.0) + 0.0001,
    }
