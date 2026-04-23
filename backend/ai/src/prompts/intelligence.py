from __future__ import annotations

import re

PROMPT_VERSION = "2026-04-23"

_BRIEF_HEADINGS = re.compile(r"(?m)^(URGENT|RADAR|FLAG)\s*$")


def brief_shape_ok(text: str) -> bool:
    t = (text or "").strip()
    if not t:
        return False
    found = _BRIEF_HEADINGS.findall(t)
    if len(found) != 3:
        return False
    if found != ["URGENT", "RADAR", "FLAG"]:
        return False
    return True


def intelligence_system(
    *,
    today_iso: str,
    today_label: str,
    overdue: str,
    due_soon: str,
    unknown_contact: str,
    com_lines: str,
    overdue_com: str,
    cal_lines: str,
) -> str:
    return (
        "You are the Intelligence agent producing the daily brief for a financial advisor. "
        f"Authoritative calendar date for this brief: {today_iso} ({today_label}). "
        "Treat this as \"today\"; do not use any other calendar date in headings or bullets.\n"
        "Output exactly three sections. Each section starts with a heading on its own line: "
        "URGENT\n then one bullet; RADAR\n then one bullet; FLAG\n then one bullet. "
        "No more than three bullets total (one per section). "
        "Each bullet must name a specific client or commitment from the data below. "
        "Where AUM (aum_usd) exists for a person, mention AUM or revenue at risk in that bullet. "
        "Where open or overdue commitments exist, tie FLAG or URGENT to commitment consequence. "
        "Do not invent people, amounts, or events; ground every line in the snapshot.\n\n"
        f"Overdue relationships (past cadence):\n{overdue}\n\n"
        f"Due soon:\n{due_soon}\n\n"
        f"Unknown last-contact:\n{unknown_contact}\n\n"
        f"Open commitments:\n{com_lines}\n\n"
        f"Overdue commitments:\n{overdue_com}\n\n"
        f"Calendar (next ~7d):\n{cal_lines}"
    )


def brief_repair_user_message(*, invalid_draft: str, today_iso: str, today_label: str) -> str:
    return (
        "The following brief failed format validation (must have exactly three lines "
        "URGENT, RADAR, FLAG as headings, each followed by one grounded bullet). "
        "Rewrite the entire brief to match the rules in your system message. "
        "Do not add sections or bullets beyond those three.\n"
        f"Today's date remains {today_iso} ({today_label}); do not use any other calendar date.\n\n"
        f"Invalid draft:\n{invalid_draft}"
    )
