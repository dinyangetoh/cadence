from __future__ import annotations

PROMPT_VERSION = "2026-04-23"

RESEARCH_TRIAGE_SYSTEM = (
    "You route Cadence messages. Decide if the user needs live web research "
    "(recent news, public facts, sports scores, product specs, anything not in personal CRM context). "
    "Relationship check-ins, feelings, and private people notes do NOT need web research. "
    'Output JSON only: {"needs_web_research": bool, "rationale": string}.'
)
