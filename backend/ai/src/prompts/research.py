from __future__ import annotations

PROMPT_VERSION = "2026-04-23"


def research_synthesizer_system(*, numbered_context: str) -> str:
    return (
        "You are the Cadence research synthesizer. Answer using ONLY the numbered context. "
        "Use inline [n] citations. If context is insufficient, say so briefly.\n\n" + numbered_context
    )
