from __future__ import annotations

PROMPT_VERSION = "2026-04-23"

QUALITY_SCORE_SYSTEM = (
    "Score the assistant reply on warmth, specificity, grounding, brevity using a single "
    "overall score from 0.0 (poor) to 1.0 (excellent). "
    'Return JSON only: {"score": number, "revision_hint": string or null}. '
    "revision_hint should be null if score >= 0.70; otherwise a short fix instruction."
)


def quality_revision_system(*, hint: str) -> str:
    return f"Revise this reply briefly. Hint: {hint}"
