from __future__ import annotations

import pytest

from prompts import companion, concierge, intelligence, judge, memory, nudge, quality, research, research_triage
from prompts.intelligence import brief_shape_ok


@pytest.mark.parametrize(
    "mod,version_attr",
    [
        (concierge, "PROMPT_VERSION"),
        (companion, "PROMPT_VERSION"),
        (intelligence, "PROMPT_VERSION"),
        (memory, "PROMPT_VERSION"),
        (nudge, "PROMPT_VERSION"),
        (quality, "PROMPT_VERSION"),
        (research, "PROMPT_VERSION"),
        (research_triage, "PROMPT_VERSION"),
    ],
)
def test_prompt_module_version_nonempty(mod, version_attr: str):
    assert getattr(mod, version_attr).strip()


def test_judge_prompt_version():
    assert judge.JUDGE_PROMPT_VERSION.strip()


def test_string_lengths():
    assert len(concierge.CONCIERGE_SYSTEM) > 80
    assert len(concierge.CONCIERGE_LEGACY_JSON_SYSTEM) > 40
    assert len(memory.PEOPLE_EXTRACTION_SYSTEM) > 80
    assert len(quality.QUALITY_SCORE_SYSTEM) > 40
    assert len(research_triage.RESEARCH_TRIAGE_SYSTEM) > 80
    assert "Return ONLY valid JSON" in judge.JUDGE_SYSTEM_PROMPT
    ctx = companion.companion_system(context_block="x", cite_block="")
    assert len(ctx) > 40
    intel = intelligence.intelligence_system(
        today_iso="2026-04-23",
        today_label="Thursday, April 23, 2026",
        overdue="a",
        due_soon="b",
        unknown_contact="c",
        com_lines="d",
        overdue_com="e",
        cal_lines="f",
    )
    assert len(intel) > 80
    assert "URGENT" in intel and "RADAR" in intel and "FLAG" in intel
    assert len(nudge.nudge_decision_system(gaps_repr="none")) > 30
    assert len(nudge.nudge_message_system(people_ctx="p")) > 40
    assert len(quality.quality_revision_system(hint="h")) > 10
    assert len(research.research_synthesizer_system(numbered_context="[1] x")) > 20
    assert len(judge.judge_user_content(user_message="u", relationship_context="r", assistant_response="a")) > 10


def test_brief_shape_ok_valid_three_sections():
    text = (
        "URGENT\n- Call Alex re overdue review.\n"
        "RADAR\n- Beth meeting Thursday.\n"
        "FLAG\n- Open commitment: tax docs.\n"
    )
    assert brief_shape_ok(text)


def test_brief_shape_ok_rejects_wrong_order_or_missing():
    assert not brief_shape_ok("")
    assert not brief_shape_ok("URGENT\nx\nRADAR\ny\n")
    assert not brief_shape_ok("FLAG\nx\nURGENT\ny\nRADAR\nz\n")
