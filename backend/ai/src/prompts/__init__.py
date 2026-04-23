from __future__ import annotations

from . import companion, concierge, intelligence, judge, memory, nudge, quality, research, research_triage

PROMPT_VERSIONS: dict[str, str] = {
    "concierge": concierge.PROMPT_VERSION,
    "companion": companion.PROMPT_VERSION,
    "intelligence": intelligence.PROMPT_VERSION,
    "memory": memory.PROMPT_VERSION,
    "nudge": nudge.PROMPT_VERSION,
    "quality": quality.PROMPT_VERSION,
    "research": research.PROMPT_VERSION,
    "research_triage": research_triage.PROMPT_VERSION,
    "judge": judge.JUDGE_PROMPT_VERSION,
}

__all__ = ["PROMPT_VERSIONS"]
