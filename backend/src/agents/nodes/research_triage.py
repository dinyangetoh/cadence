from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field

from agents.state import OrbitState
from shared.models_registry import ModelRegistry, parse_model_overrides


class TriageOut(BaseModel):
    needs_web_research: bool = Field(
        description="True if answering needs fresh public facts, news, or verifiable web data."
    )
    rationale: str = ""


async def research_triage_node(state: OrbitState, config: RunnableConfig) -> dict[str, Any]:
    if state.get("needs_research"):
        return {}
    conf = config.get("configurable", {})
    api_key = conf.get("openai_api_key") or None
    if not api_key:
        return {"needs_research": False}
    msg = (state.get("incoming_message") or "").strip()
    if len(msg) < 6:
        return {"needs_research": False}

    registry: ModelRegistry = conf["registry"]
    uid = UUID(state["user_id"])
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("memory", user_id=uid, overrides=overrides)
    llm = ChatOpenAI(
        model=resolved.model.replace("openai/", ""),
        temperature=0,
        api_key=api_key,
        model_kwargs={"response_format": {"type": "json_object"}},
    )
    system = SystemMessage(
        content=(
            "You route SocialOrbit messages. Decide if the user needs live web research "
            "(recent news, public facts, sports scores, product specs, anything not in personal CRM context). "
            "Relationship check-ins, feelings, and private people notes do NOT need web research. "
            'Output JSON only: {"needs_web_research": bool, "rationale": string}.'
        )
    )
    structured = llm.with_structured_output(TriageOut, method="function_calling")
    parsed: TriageOut | None = None
    try:
        raw_out = await structured.ainvoke([system, HumanMessage(content=msg[:2000])])
        if isinstance(raw_out, TriageOut):
            parsed = raw_out
        elif isinstance(raw_out, dict):
            parsed = TriageOut.model_validate(raw_out)
    except Exception:
        pass
    if parsed is None:
        fallback = await llm.ainvoke([system, HumanMessage(content=msg[:2000])])
        text = fallback.content if isinstance(fallback.content, str) else str(fallback.content)
        try:
            data = json.loads(text)
            parsed = TriageOut(
                needs_web_research=bool(data.get("needs_web_research")),
                rationale=str(data.get("rationale", "")),
            )
        except (json.JSONDecodeError, TypeError):
            parsed = TriageOut(needs_web_research=False, rationale="parse_error")

    return {
        "needs_research": bool(parsed.needs_web_research),
        "cost_usd": state.get("cost_usd", 0.0) + 0.00005,
    }
