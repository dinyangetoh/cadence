"""Research triage: when reached from the compiled graph, Concierge already set needs_research.

The LLM branch below only runs if needs_research is false (e.g. direct node tests or future callers).
"""

from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field

from graph.state import CadenceState
from prompts.research_triage import RESEARCH_TRIAGE_SYSTEM
from shared.models_registry import ModelRegistry, parse_model_overrides


class TriageOut(BaseModel):
    needs_web_research: bool = Field(
        description="True if answering needs fresh public facts, news, or verifiable web data."
    )
    rationale: str = ""
    confirm_with_user: bool = Field(
        default=False,
        description=(
            "True if a web search is warranted but should be confirmed by the user first "
            "(ambiguous query, sensitive topic, or high cost). Never true for automated batch/cron jobs."
        ),
    )


async def research_triage_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    if state.get("needs_research"):
        return {"research_confirm_with_user": False}
    # Unreachable from build_graph() today; kept for isolated tests / tooling.
    conf = config.get("configurable", {})
    api_key = conf.get("openai_api_key") or None
    if not api_key:
        return {"needs_research": False, "research_confirm_with_user": False}
    msg = (state.get("incoming_message") or "").strip()
    if len(msg) < 6:
        return {"needs_research": False, "research_confirm_with_user": False}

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
    system = SystemMessage(content=RESEARCH_TRIAGE_SYSTEM)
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
                confirm_with_user=bool(data.get("confirm_with_user")),
            )
        except (json.JSONDecodeError, TypeError):
            parsed = TriageOut(needs_web_research=False, rationale="parse_error")

    needs = bool(parsed.needs_web_research)
    return {
        "needs_research": needs,
        "research_confirm_with_user": bool(parsed.confirm_with_user) and needs,
        "cost_usd": state.get("cost_usd", 0.0) + 0.00005,
    }
