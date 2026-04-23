from __future__ import annotations

from graph.builder import build_graph


def test_compiled_graph_includes_judge():
    g = build_graph()
    graph = g.get_graph()
    assert "judge" in graph.nodes
    assert "quality" in graph.nodes


def test_compiled_graph_includes_research_triage():
    g = build_graph()
    graph = g.get_graph()
    assert "research_triage" in graph.nodes


def test_memory_routes_to_triage_for_web_channel():
    from graph.builder import route_after_memory

    assert route_after_memory({"channel": "web"}) == "research_triage"
    assert route_after_memory({"channel": "telegram"}) == "research_triage"
    assert route_after_memory({"channel": "cron_brief"}) == "intelligence"
    assert route_after_memory({"channel": "cron_nudge"}) == "nudge"


def test_route_after_research_triage():
    from graph.builder import route_after_research_triage

    assert route_after_research_triage({"needs_research": True}) == "research"
    assert route_after_research_triage({"needs_research": False}) == "companion"
    assert route_after_research_triage({}) == "companion"


def test_route_after_quality():
    from graph.builder import route_after_quality

    assert route_after_quality({"revision_hint": "be warmer"}) == "companion"
    assert route_after_quality({"revision_hint": None}) == "judge"
    assert route_after_quality({}) == "judge"
