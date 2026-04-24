from __future__ import annotations

from graph.builder import build_graph


def test_compiled_graph_includes_guardrails():
    g = build_graph()
    graph = g.get_graph()
    assert "guardrails_check" in graph.nodes


def test_route_after_guardrails():
    from langgraph.graph import END

    from graph.builder import route_after_guardrails

    assert route_after_guardrails({"guardrail_denied": True}) == END
    assert route_after_guardrails({"guardrail_denied": False}) == "concierge"
    assert route_after_guardrails({}) == "concierge"


def test_compiled_graph_includes_judge():
    g = build_graph()
    graph = g.get_graph()
    assert "judge" in graph.nodes
    assert "quality" in graph.nodes


def test_compiled_graph_includes_research_triage():
    g = build_graph()
    graph = g.get_graph()
    assert "research_triage" in graph.nodes


def test_memory_routes_to_companion_when_plan_omits_research():
    from graph.builder import route_after_memory

    plan_only_chat = {
        "channel": "web",
        "execution_plan": {
            "sequence": ["memory", "companion"],
            "agentsRequired": ["memory", "companion"],
        },
    }
    assert route_after_memory(plan_only_chat) == "companion"
    assert route_after_memory({**plan_only_chat, "channel": "telegram"}) == "companion"
    assert route_after_memory({"channel": "cron_brief"}) == "intelligence"
    assert route_after_memory({"channel": "cron_nudge"}) == "nudge"


def test_memory_routes_to_research_triage_when_plan_includes_research():
    from graph.builder import route_after_memory

    st = {
        "channel": "web",
        "execution_plan": {
            "sequence": ["memory", "research", "companion"],
            "agentsRequired": ["memory", "research", "companion"],
        },
    }
    assert route_after_memory(st) == "research_triage"
    assert route_after_memory({**st, "channel": "telegram"}) == "research_triage"


def test_memory_routes_to_intelligence_when_plan_requires():
    from graph.builder import route_after_memory

    st = {
        "channel": "web",
        "execution_plan": {"sequence": ["memory", "intelligence", "companion"], "agentsRequired": []},
    }
    assert route_after_memory(st) == "intelligence"
    st2 = {
        "channel": "telegram",
        "execution_plan": {"agentsRequired": ["memory", "intelligence", "companion"], "sequence": ["memory"]},
    }
    assert route_after_memory(st2) == "intelligence"


def test_route_after_intelligence():
    from graph.builder import route_after_intelligence

    assert route_after_intelligence({"channel": "cron_brief"}) == "quality"
    no_research = {
        "channel": "web",
        "execution_plan": {
            "sequence": ["memory", "intelligence", "companion"],
            "agentsRequired": ["memory", "intelligence", "companion"],
        },
    }
    assert route_after_intelligence(no_research) == "companion"
    assert route_after_intelligence({**no_research, "channel": "telegram"}) == "companion"
    with_research = {
        "channel": "web",
        "execution_plan": {
            "sequence": ["memory", "intelligence", "research", "companion"],
            "agentsRequired": ["memory", "intelligence", "research", "companion"],
        },
    }
    assert route_after_intelligence(with_research) == "research_triage"


def test_route_after_research_hitl():
    from graph.builder import route_after_research_hitl

    assert route_after_research_hitl({"needs_research": True}) == "research"
    assert route_after_research_hitl({"needs_research": False}) == "companion"
    assert route_after_research_hitl({}) == "companion"


def test_compiled_graph_includes_research_hitl():
    g = build_graph()
    graph = g.get_graph()
    assert "research_hitl" in graph.nodes


def test_route_after_quality():
    from graph.builder import route_after_quality

    assert route_after_quality({"revision_hint": "be warmer"}) == "companion"
    assert route_after_quality({"revision_hint": None}) == "judge"
    assert route_after_quality({}) == "judge"
