from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI

from graph.state import CadenceState
from prompts.quality import QUALITY_SCORE_SYSTEM, quality_revision_system
from shared.models_registry import ModelRegistry, parse_model_overrides


async def quality_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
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
    system = SystemMessage(content=QUALITY_SCORE_SYSTEM)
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
    if score < 7.0 and hint and state.get("channel") != "cron_brief":
        rev = ChatOpenAI(
            model=resolved.model.replace("openai/", ""),
            temperature=0.4,
            api_key=conf.get("openai_api_key") or None,
        )
        r2 = await rev.ainvoke(
            [
                SystemMessage(content=quality_revision_system(hint=str(hint))),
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
