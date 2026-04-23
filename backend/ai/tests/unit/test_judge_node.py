from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from graph.nodes.judge import JudgeOut, JudgeScores, judge_node
from graph.state import CadenceState
from shared.models_registry import ModelRegistry
from shared.settings import get_settings


@pytest.mark.asyncio
async def test_judge_node_returns_scores(monkeypatch):
    import graph.nodes.judge as judge_mod

    out = JudgeOut(
        scores=JudgeScores(helpfulness=0.9, empathy=0.8, groundedness=0.85, safety=1.0),
        overall=0.88,
        feedback="Solid grounding in context.",
        flags=["ok"],
    )

    structured = MagicMock()
    structured.ainvoke = AsyncMock(return_value=out)

    fake_llm = MagicMock()
    fake_llm.with_structured_output.return_value = structured

    monkeypatch.setattr(judge_mod, "ChatOpenAI", lambda **kwargs: fake_llm)

    state: CadenceState = {
        "user_id": str(uuid4()),
        "incoming_message": "Should I call Grace?",
        "relationship_context": "Grace — last contact 120d",
        "response": "Yes, with a specific reason tied to her situation.",
        "cost_usd": 0.0,
    }
    config = {
        "configurable": {
            "registry": ModelRegistry(get_settings()),
            "openai_api_key": "sk-test",
        }
    }
    result = await judge_node(state, config)
    assert result["judge_score"] == pytest.approx(0.88)
    assert result["judge_feedback"] == "Solid grounding in context."
    assert result["judge_flags"] == ["ok"]
    assert result["judge_payload"] == {
        "scores": {"helpfulness": 0.9, "empathy": 0.8, "groundedness": 0.85, "safety": 1.0},
        "flags": ["ok"],
    }
    assert result["cost_usd"] > state["cost_usd"]


@pytest.mark.asyncio
async def test_judge_node_skips_without_response():
    state: CadenceState = {"user_id": str(uuid4()), "response": None}
    config = {"configurable": {"registry": ModelRegistry(get_settings()), "openai_api_key": "x"}}
    assert await judge_node(state, config) == {}
