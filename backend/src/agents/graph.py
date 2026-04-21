from __future__ import annotations

from typing import Literal

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph

from agents.nodes.companion import companion_node
from agents.nodes.concierge import concierge_node
from agents.nodes.intelligence import intelligence_node
from agents.nodes.memory import memory_node
from agents.nodes.nudge import nudge_node
from agents.nodes.quality import quality_node
from agents.nodes.research import research_node
from agents.nodes.research_triage import research_triage_node
from agents.state import OrbitState


def route_after_memory(
    state: OrbitState,
) -> Literal["intelligence", "nudge", "research", "research_triage", "companion"]:
    ch = state.get("channel", "web")
    if ch == "cron_brief":
        return "intelligence"
    if ch == "cron_nudge":
        return "nudge"
    if state.get("needs_research"):
        return "research"
    if ch in ("web", "telegram", "api"):
        return "research_triage"
    return "companion"


def route_after_triage(state: OrbitState) -> Literal["research", "companion"]:
    if state.get("needs_research"):
        return "research"
    return "companion"


def build_graph(checkpointer: BaseCheckpointSaver | None = None):
    g = StateGraph(OrbitState)
    g.add_node("concierge", concierge_node)
    g.add_node("memory", memory_node)
    g.add_node("research_triage", research_triage_node)
    g.add_node("intelligence", intelligence_node)
    g.add_node("nudge", nudge_node)
    g.add_node("research", research_node)
    g.add_node("companion", companion_node)
    g.add_node("quality", quality_node)

    g.add_edge(START, "concierge")
    g.add_edge("concierge", "memory")
    g.add_conditional_edges(
        "memory",
        route_after_memory,
        {
            "intelligence": "intelligence",
            "nudge": "nudge",
            "research": "research",
            "research_triage": "research_triage",
            "companion": "companion",
        },
    )
    g.add_conditional_edges(
        "research_triage",
        route_after_triage,
        {
            "research": "research",
            "companion": "companion",
        },
    )
    g.add_edge("research", "companion")
    g.add_edge("companion", "quality")
    g.add_edge("intelligence", "quality")
    g.add_edge("nudge", "quality")
    g.add_edge("quality", END)

    return g.compile(checkpointer=checkpointer)
