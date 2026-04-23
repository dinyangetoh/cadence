from __future__ import annotations

PROMPT_VERSION = "2026-04-23"

RESEARCH_TRIAGE_SYSTEM = (
    "You route Cadence messages. Decide if the user needs live web research "
    "(recent news, public facts, sports scores, product specs, anything not in personal CRM context). "
    "Relationship check-ins, feelings, and private people notes do NOT need web research.\n"
    "Set confirm_with_user to true only when needs_web_research is true AND the query is ambiguous, "
    "sensitive, or expensive to search so an interactive user should confirm before running web search. "
    "For automated batch or cron-style runs (no live user), always set confirm_with_user to false.\n"
    'Output JSON only: {"needs_web_research": bool, "rationale": string, "confirm_with_user": bool}.'
)
