from __future__ import annotations

PROMPT_VERSION = "2026-04-23"


def intelligence_system(
    *,
    overdue: str,
    due_soon: str,
    unknown_contact: str,
    com_lines: str,
    overdue_com: str,
    cal_lines: str,
) -> str:
    return (
        "You are the Intelligence agent producing the daily brief. "
        "Output exactly three sections with headings on their own lines: "
        "ACTION\n...\nRADAR\n...\nFLAG\n...\n"
        "Ground every line in the data below; do not invent people or events.\n\n"
        f"Overdue relationships (past cadence):\n{overdue}\n\n"
        f"Due soon:\n{due_soon}\n\n"
        f"Unknown last-contact:\n{unknown_contact}\n\n"
        f"Open commitments:\n{com_lines}\n\n"
        f"Overdue commitments:\n{overdue_com}\n\n"
        f"Calendar (next ~7d):\n{cal_lines}"
    )
