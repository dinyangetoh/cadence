from __future__ import annotations

from typing import Literal

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph

from engine.guardrails import guardrails_node
from graph.nodes.companion import companion_node
from graph.nodes.concierge import concierge_node
from graph.nodes.intelligence import intelligence_node
from graph.nodes.judge import judge_node
from graph.nodes.memory import memory_node
from graph.nodes.nudge import nudge_node
from graph.nodes.quality import quality_node
from graph.nodes.research import research_node
from graph.nodes.research_hitl import research_hitl_node
from graph.nodes.research_triage import research_triage_node
from graph.state import CadenceState


def route_after_guardrails(state: CadenceState) -> str:
    return END if state.get("guardrail_denied") else "concierge"


def _plan_requests_intelligence(state: CadenceState) -> bool:
    plan = state.get("execution_plan") or {}
    if not isinstance(plan, dict):
        return False
    seq = plan.get("sequence") or []
    agents = plan.get("agentsRequired") or []
    if not isinstance(seq, list):
        seq = []
    if not isinstance(agents, list):
        agents = []
    return "intelligence" in seq or "intelligence" in agents


def _plan_requests_research(state: CadenceState) -> bool:
    plan = state.get("execution_plan") or {}
    if not isinstance(plan, dict):
        return False
    seq = plan.get("sequence") or []
    agents = plan.get("agentsRequired") or []
    if not isinstance(seq, list):
        seq = []
    if not isinstance(agents, list):
        agents = []
    return "research" in seq or "research" in agents


def route_after_memory(
    state: CadenceState,
) -> Literal["intelligence", "nudge", "research_triage", "companion"]:
    ch = state.get("channel", "web")
    if ch == "cron_brief":
        return "intelligence"
    if ch == "cron_nudge":
        return "nudge"
    if ch not in ("cron_brief", "cron_nudge") and _plan_requests_intelligence(state):
        return "intelligence"
    if _plan_requests_research(state):
        return "research_triage"
    return "companion"


def route_after_intelligence(
    state: CadenceState,
) -> Literal["quality", "research_triage", "companion"]:
    if state.get("channel") == "cron_brief":
        return "quality"
    if _plan_requests_research(state):
        return "research_triage"
    return "companion"


def route_after_research_hitl(state: CadenceState) -> Literal["research", "companion"]:
    if state.get("needs_research"):
        return "research"
    return "companion"


def route_after_quality(state: CadenceState) -> Literal["companion", "judge"]:
    if state.get("revision_hint"):
        return "companion"
    return "judge"


def build_graph(checkpointer: BaseCheckpointSaver | None = None):
    g = StateGraph(CadenceState)
    g.add_node("guardrails_check", guardrails_node)
    g.add_node("concierge", concierge_node)
    g.add_node("memory", memory_node)
    g.add_node("intelligence", intelligence_node)
    g.add_node("nudge", nudge_node)
    g.add_node("research", research_node)
    g.add_node("research_triage", research_triage_node)
    g.add_node("research_hitl", research_hitl_node)
    g.add_node("companion", companion_node)
    g.add_node("quality", quality_node)
    g.add_node("judge", judge_node)

    g.add_edge(START, "guardrails_check")
    g.add_conditional_edges(
        "guardrails_check",
        route_after_guardrails,
        {"concierge": "concierge", END: END},
    )
    g.add_edge("concierge", "memory")
    g.add_conditional_edges(
        "memory",
        route_after_memory,
        {
            "intelligence": "intelligence",
            "nudge": "nudge",
            "research_triage": "research_triage",
            "companion": "companion",
        },
    )
    g.add_edge("research_triage", "research_hitl")
    g.add_conditional_edges(
        "research_hitl",
        route_after_research_hitl,
        {
            "research": "research",
            "companion": "companion",
        },
    )
    g.add_edge("research", "companion")
    g.add_edge("companion", "quality")
    g.add_conditional_edges(
        "intelligence",
        route_after_intelligence,
        {
            "quality": "quality",
            "research_triage": "research_triage",
            "companion": "companion",
        },
    )
    g.add_edge("nudge", "quality")
    g.add_conditional_edges(
        "quality",
        route_after_quality,
        {
            "companion": "companion",
            "judge": "judge",
        },
    )
    g.add_edge("judge", END)

    return g.compile(checkpointer=checkpointer)
