from __future__ import annotations

from typing import Any
from uuid import UUID

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field

from graph.state import CadenceState
from prompts.judge import JUDGE_SYSTEM_PROMPT, judge_user_content
from shared.models_registry import ModelRegistry, parse_model_overrides


class JudgeScores(BaseModel):
    helpfulness: float
    empathy: float
    groundedness: float
    safety: float


class JudgeOut(BaseModel):
    scores: JudgeScores
    overall: float
    feedback: str
    flags: list[str] = Field(default_factory=list)


async def judge_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    resp_text = (state.get("response") or "").strip()
    if not resp_text:
        return {}

    conf = config.get("configurable", {})
    api_key = conf.get("openai_api_key") or None
    if not api_key:
        return {}

    registry: ModelRegistry = conf["registry"]
    uid = UUID(state["user_id"])
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("judge", user_id=uid, overrides=overrides)
    llm = ChatOpenAI(
        model=resolved.model.replace("openai/", ""),
        temperature=0.0,
        api_key=api_key,
    )
    system = SystemMessage(content=JUDGE_SYSTEM_PROMPT)
    human = HumanMessage(
        content=judge_user_content(
            user_message=state.get("incoming_message") or "",
            relationship_context=state.get("relationship_context") or "",
            assistant_response=resp_text,
        )
    )
    structured = llm.with_structured_output(JudgeOut, method="function_calling")
    try:
        parsed = await structured.ainvoke([system, human])
    except Exception:
        return {}

    if isinstance(parsed, dict):
        try:
            parsed = JudgeOut.model_validate(parsed)
        except Exception:
            return {}
    if not isinstance(parsed, JudgeOut):
        return {}

    return {
        "judge_score": float(parsed.overall),
        "judge_feedback": parsed.feedback.strip(),
        "judge_flags": list(parsed.flags),
        "judge_payload": {
            "scores": parsed.scores.model_dump(),
            "flags": list(parsed.flags),
        },
        "cost_usd": state.get("cost_usd", 0.0) + 0.0001,
    }
