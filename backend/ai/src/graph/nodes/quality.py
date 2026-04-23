from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI

from graph.state import CadenceState
from prompts.quality import QUALITY_SCORE_SYSTEM
from shared.models_registry import ModelRegistry, parse_model_overrides


def _normalize_unit_score(raw: float) -> float:
    if raw > 1.0:
        return max(0.0, min(1.0, raw / 10.0))
    return max(0.0, min(1.0, raw))


async def quality_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    resp_text = state.get("response")
    if not resp_text:
        return {"revision_hint": None}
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
    score = 0.75
    hint: str | None = None
    try:
        data = json.loads(raw)
        score = _normalize_unit_score(float(data.get("score", 0.75)))
        hint = data.get("revision_hint")
        if hint is not None and isinstance(hint, str):
            hint = hint.strip() or None
        else:
            hint = None
    except (json.JSONDecodeError, TypeError, ValueError):
        score = 0.75
        hint = None

    cost_extra = 0.0001
    base: dict[str, Any] = {
        "quality_score": score,
        "cost_usd": state.get("cost_usd", 0.0) + cost_extra,
        "revision_hint": None,
    }

    if state.get("channel") == "cron_brief":
        return base

    if (
        state.get("from_companion_chain")
        and score < 0.70
        and (state.get("quality_retry_count") or 0) < 2
        and hint
    ):
        cnt = state.get("quality_retry_count") or 0
        base["revision_hint"] = hint
        base["quality_retry_count"] = cnt + 1
        return base

    return base
