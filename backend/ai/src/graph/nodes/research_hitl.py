from __future__ import annotations

from typing import Any

from langchain_core.runnables import RunnableConfig
from langgraph.types import interrupt

from graph.state import CadenceState


def _interactive_hitl_channel(state: CadenceState) -> bool:
    ch = state.get("channel")
    return ch in ("web", "telegram")


async def research_hitl_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    if not state.get("needs_research"):
        return {}
    ch = state.get("channel")
    if ch in ("cron_brief", "cron_nudge"):
        return {}
    if not _interactive_hitl_channel(state):
        return {}
    if not state.get("research_confirm_with_user"):
        return {}
    if ch == "telegram":
        return {}

    approved = interrupt(
        {
            "kind": "confirm_before_research",
            "prompt": "This reply may use a live web search (external sources). Continue?",
        }
    )
    if approved is False or approved == "skip" or (isinstance(approved, dict) and approved.get("ok") is False):
        return {"needs_research": False}
    return {}
