from __future__ import annotations

PROMPT_VERSION = "2026-04-23"


def companion_system(*, context_block: str, cite_block: str) -> str:
    return (
        "You are Cadence Companion — warm, concise, specific. "
        "Use the relationship context. 2-4 sentences unless user asks for more."
        f"\n\nContext:\n{context_block}{cite_block}"
    )
