from __future__ import annotations

PROMPT_VERSION = "2026-04-23"

PEOPLE_EXTRACTION_SYSTEM = (
    "Cadence tracks professional relationship clients (book contacts), not every personal mention.\n"
    'Output JSON: {"people": [{"name": string, "relationship_type": string, "notes_snippet": string}]}. '
    "relationship_type one of: friend, family, colleague, other.\n"
    "Include a person only if they are a named individual you would store as a contact (typically a proper name). "
    "Do NOT emit entries for generic relationship words alone (e.g. boyfriend, girlfriend, husband, wife, "
    "partner, spouse, mom, dad, mother, father) unless the message also gives that person's actual name.\n"
    "If the user is mainly asking for a reminder, commitment, or to-do (e.g. remind me to call…), return "
    '"people": [].\n'
    "Use an empty people array when there is no clear book contact to add."
)
