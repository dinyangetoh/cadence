from __future__ import annotations

from typing import Literal

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph

from graph.nodes.companion import companion_node
from graph.nodes.concierge import concierge_node
from graph.nodes.intelligence import intelligence_node
from graph.nodes.judge import judge_node
from graph.nodes.memory import memory_node
from graph.nodes.nudge import nudge_node
from graph.nodes.quality import quality_node
from graph.nodes.research import research_node
from graph.state import CadenceState


def route_after_memory(
    state: CadenceState,
) -> Literal["intelligence", "nudge", "research", "companion"]:
    ch = state.get("channel", "web")
    if ch == "cron_brief":
        return "intelligence"
    if ch == "cron_nudge":
        return "nudge"
    # Route is driven by the Concierge's ExecutionPlan, not hardcoded channel logic.
    # If the plan lists "research" as a required agent, send there; otherwise go straight to companion.
    plan = state.get("execution_plan") or {}
    agents_required = list(plan.get("agentsRequired") or [])
    if "research" in agents_required:
        return "research"
    return "companion"


def build_graph(checkpointer: BaseCheckpointSaver | None = None):
    g = StateGraph(CadenceState)
    g.add_node("concierge", concierge_node)
    g.add_node("memory", memory_node)
    g.add_node("intelligence", intelligence_node)
    g.add_node("nudge", nudge_node)
    g.add_node("research", research_node)
    g.add_node("companion", companion_node)
    g.add_node("quality", quality_node)
    g.add_node("judge", judge_node)

    g.add_edge(START, "concierge")
    g.add_edge("concierge", "memory")
    g.add_conditional_edges(
        "memory",
        route_after_memory,
        {
            "intelligence": "intelligence",
            "nudge": "nudge",
            "research": "research",
            "companion": "companion",
        },
    )
    g.add_edge("research", "companion")
    g.add_edge("companion", "quality")
    g.add_edge("intelligence", "quality")
    g.add_edge("nudge", "quality")
    g.add_edge("quality", "judge")
    g.add_edge("judge", END)

    return g.compile(checkpointer=checkpointer)
