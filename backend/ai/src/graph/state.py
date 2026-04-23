from __future__ import annotations

from typing import Annotated, Literal

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage
from langgraph.graph.message import add_messages
from typing_extensions import TypedDict


class ExecutionPlanDict(TypedDict, total=False):
    primaryIntent: str
    agentsRequired: list[str]
    sequence: list[str]
    contextNeeded: list[str]
    reasoning: str


class CadenceState(TypedDict, total=False):
    user_id: str
    channel: Literal["telegram", "web", "cron_brief", "cron_nudge", "api"]
    incoming_message: str | None
    correlation_id: str
    chat_thread_id: str | None
    execution_plan: ExecutionPlanDict | None
    relationship_context: str
    relevant_people: list[dict]
    calendar_snapshot: dict | None
    commitments_snapshot: list[dict]
    research_citations: list[dict]
    research_summary: str
    messages: Annotated[list[BaseMessage], add_messages]
    response: str | None
    from_companion_chain: bool | None
    quality_retry_count: int | None
    revision_hint: str | None
    quality_score: float | None
    judge_score: float | None
    judge_feedback: str | None
    judge_flags: list[str] | None
    judge_payload: dict | None
    cost_usd: float
    needs_research: bool
    research_confirm_with_user: bool | None
    langsmith_run_url: str | None
    companion_tool_trace: list[dict]
    guardrail_denied: bool | None


def user_message(text: str) -> HumanMessage:
    return HumanMessage(content=text)


def ai_message(text: str) -> AIMessage:
    return AIMessage(content=text)
