from __future__ import annotations

from graph.builder import build_graph


def test_compiled_graph_includes_judge():
    g = build_graph()
    graph = g.get_graph()
    assert "judge" in graph.nodes
    assert "quality" in graph.nodes
