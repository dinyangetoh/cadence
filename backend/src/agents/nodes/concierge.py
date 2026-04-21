from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field

from agents.state import ExecutionPlanDict, OrbitState
from shared.models_registry import ModelRegistry, parse_model_overrides


class ConciergePlanOut(BaseModel):
    primaryIntent: str = Field(description="Short intent label, e.g. chat, plan, catch_up")
    agentsRequired: list[str] = Field(description="Subset of: memory, companion, intelligence, research")
    sequence: list[str] = Field(description="Ordered agent names to run before quality")
    contextNeeded: list[str] = Field(
        description=(
            "Concrete bullets for downstream agents: who is involved, relationship cues, "
            "dates, open loops. At least one item when the user mentions people or commitments."
        )
    )
    reasoning: str = Field(
        description="1–3 sentences: why this routing and what you expect memory/companion to use."
    )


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
            "You are the Concierge planner for SocialOrbit, a relationship copilot.\n"
            "Choose agents: memory (relationship graph + recall), companion (main reply), "
            "intelligence (briefs, overdue patterns — usually cron only), research (external facts).\n"
            "For normal chat that draws on relationships, use memory then companion.\n"
            "contextNeeded must list specific facts or questions ops should resolve — not generic phrases.\n"
            "If the user only greets or asks something generic with no people/topics, contextNeeded may be one item "
            "like \"No specific people or dates mentioned yet.\" but reasoning should still justify the plan."
        )
    )
    human_text = state.get("incoming_message") or ""
    structured = llm.with_structured_output(ConciergePlanOut, method="function_calling")
    try:
        parsed = await structured.ainvoke([system, HumanMessage(content=human_text)])
    except Exception:
        parsed = None

    plan_out: ConciergePlanOut | None = None
    if isinstance(parsed, ConciergePlanOut):
        plan_out = parsed
    elif isinstance(parsed, dict):
        try:
            plan_out = ConciergePlanOut.model_validate(parsed)
        except Exception:
            plan_out = None

    if plan_out is not None:
        plan: ExecutionPlanDict = {
            "primaryIntent": plan_out.primaryIntent,
            "agentsRequired": list(plan_out.agentsRequired),
            "sequence": list(plan_out.sequence),
            "contextNeeded": list(plan_out.contextNeeded),
            "reasoning": plan_out.reasoning,
        }
    else:
        fallback = ChatOpenAI(
            model=resolved.model.replace("openai/", ""),
            temperature=resolved.temperature,
            api_key=conf.get("openai_api_key") or None,
        )
        legacy = SystemMessage(
            content=(
                "You are the Concierge planner. Output ONLY valid JSON with keys: "
                "primaryIntent (string), agentsRequired (array of: memory, companion, intelligence, research), "
                "sequence (ordered agent names), contextNeeded (strings with concrete topics/names), "
                "reasoning (string explaining the plan)."
            )
        )
        resp = await fallback.ainvoke([legacy, human_text])
        raw = resp.content if isinstance(resp.content, str) else str(resp.content)
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            data = {
                "primaryIntent": "chat",
                "agentsRequired": ["memory", "companion"],
                "sequence": ["memory", "companion"],
                "contextNeeded": ["Parse failure — defaulting to memory + companion."],
                "reasoning": raw[:500],
            }
        plan = {
            "primaryIntent": str(data.get("primaryIntent", "chat")),
            "agentsRequired": list(data.get("agentsRequired", ["memory", "companion"])),
            "sequence": list(data.get("sequence", ["memory", "companion"])),
            "contextNeeded": list(
                data.get("contextNeeded", []) or ["No structured context extracted."]
            ),
            "reasoning": str(data.get("reasoning", "")),
        }

    if not plan.get("contextNeeded"):
        plan["contextNeeded"] = ["No explicit context bullets; rely on user message."]
    if not plan.get("reasoning"):
        plan["reasoning"] = "Default concierge path."

    needs_research = "research" in plan["agentsRequired"] or "research" in plan["sequence"]
    return {
        "execution_plan": plan,
        "needs_research": needs_research,
        "cost_usd": state.get("cost_usd", 0.0) + 0.0001,
    }
