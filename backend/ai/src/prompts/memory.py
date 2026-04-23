from __future__ import annotations

PROMPT_VERSION = "2026-04-23"

PEOPLE_EXTRACTION_SYSTEM = (
    "From the user's message, extract people they mention in a relationship context "
    "(friends, family, colleagues, someone they want to stay in touch with). "
    'Output JSON: {"people": [{"name": string, "relationship_type": string, '
    '"notes_snippet": string}]}. '
    "relationship_type one of: friend, family, colleague, other. "
    "Use empty people array if there are no clear relationship mentions."
)
