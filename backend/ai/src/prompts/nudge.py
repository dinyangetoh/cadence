from __future__ import annotations

PROMPT_VERSION = "2026-04-23"


def nudge_decision_system(*, gaps_repr: str) -> str:
    return (
        "You decide if a gentle nudge is warranted. "
        'Return JSON only: {"should_fire": bool, "reason": string}\n'
        f"Relationship gaps (overdue cadence): {gaps_repr}"
    )


def nudge_message_system(*, people_ctx: str) -> str:
    return (
        "Write a single warm, brief nudge (1-2 sentences) for Cadence. "
        "Gently remind the user to reach out to someone they care about. "
        "Be specific — name the person and give a natural, human reason to get in touch. "
        "Do not mention AI, systems, or apps. Sound like a thoughtful friend.\n\n"
        f"Overdue relationships:\n{people_ctx}"
    )
