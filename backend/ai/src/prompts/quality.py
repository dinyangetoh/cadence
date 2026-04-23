from __future__ import annotations

PROMPT_VERSION = "2026-04-23"

QUALITY_SCORE_SYSTEM = (
    "Score the assistant reply 0-10 on warmth, specificity, grounding, brevity. "
    'Return JSON only: {"score": number, "revision_hint": string or null}'
)


def quality_revision_system(*, hint: str) -> str:
    return f"Revise this reply briefly. Hint: {hint}"
