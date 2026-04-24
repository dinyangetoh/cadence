from __future__ import annotations

from typing import Any
from uuid import UUID

import structlog
from fastmcp import FastMCP

from db.session import get_session_factory
from graph.relationship_context import build_book_view
from graph.tools.add_person import build_add_person_tool
from graph.tools.create_commitment import build_create_commitment_tool
from graph.tools.update_person import build_update_person_book_fields_tool

log = structlog.get_logger()

mcp = FastMCP(
    "Cadence — Relationship Intelligence",
    instructions=(
        "Cadence is a relationship intelligence platform for financial advisors. "
        "Use get_book to read a user's client book, then use the write tools to add people, "
        "log commitments, or update book health. Always pass the user's UUID as user_id."
    ),
)


# ── Resource ────────────────────────────────────────────────────────────────


@mcp.resource("book://{user_id}")
async def get_book(user_id: str) -> str:
    """Return the full formatted relationship book for an advisor (clients, AUM, risk, commitments)."""
    try:
        uid = UUID(user_id)
    except ValueError:
        return "Error: user_id must be a valid UUID."
    async with get_session_factory()() as session:
        ctx, _ = await build_book_view(session, uid, recall_lines=None)
    log.info("mcp_resource_read", resource="book", user_id=user_id)
    return ctx or "No people in your book yet."


# ── Tools ────────────────────────────────────────────────────────────────────


@mcp.tool()
async def add_person(
    user_id: str,
    name: str,
    relationship_type: str = "client",
    aum_usd: float | None = None,
    priority: str = "medium",
    contact_cadence_days: int = 30,
    notes: str | None = None,
    risk_level: str | None = None,
) -> str:
    """
    Add a new person or client to the advisor's book.

    - relationship_type: client | prospect | friend | other
    - aum_usd: assets under management in USD (e.g. 677000 for $677K)
    - priority: high | medium | low
    - contact_cadence_days: outreach frequency in days (default 30)
    - notes: role, company, context — free text
    - risk_level: green | amber | red (omit if unknown)

    Returns the new person_id which can be passed to create_commitment.
    """
    try:
        uid = UUID(user_id)
    except ValueError:
        return "Error: user_id must be a valid UUID."
    trace: list[dict[str, Any]] = []
    async with get_session_factory()() as session:
        tool = build_add_person_tool(
            session=session,
            user_id=uid,
            sse_run_id=None,
            correlation_id="mcp",
            trace=trace,
        )
        result = await tool.ainvoke(
            {
                "name": name,
                "relationship_type": relationship_type,
                "aum_usd": aum_usd,
                "priority": priority,
                "contact_cadence_days": contact_cadence_days,
                "notes": notes,
                "risk_level": risk_level,
            }
        )
        await session.commit()
    log.info("mcp_tool_called", tool="add_person", user_id=user_id, trace=trace)
    return str(result)


@mcp.tool()
async def create_commitment(
    user_id: str,
    title: str,
    due_date: str | None = None,
    priority: str = "medium",
    notes: str | None = None,
    related_person_id: str | None = None,
) -> str:
    """
    Create a new open commitment or task for the advisor.

    - title: what needs to be done (concise action phrase)
    - due_date: YYYY-MM-DD format, omit if unknown
    - priority: high | medium | low
    - related_person_id: UUID of the person this commitment concerns (from add_person or get_book)
    """
    try:
        uid = UUID(user_id)
    except ValueError:
        return "Error: user_id must be a valid UUID."
    trace: list[dict[str, Any]] = []
    async with get_session_factory()() as session:
        tool = build_create_commitment_tool(
            session=session,
            user_id=uid,
            sse_run_id=None,
            correlation_id="mcp",
            trace=trace,
        )
        result = await tool.ainvoke(
            {
                "title": title,
                "due_date": due_date,
                "priority": priority,
                "notes": notes,
                "related_person_id": related_person_id,
            }
        )
        await session.commit()
    log.info("mcp_tool_called", tool="create_commitment", user_id=user_id, trace=trace)
    return str(result)


@mcp.tool()
async def update_person_book_fields(
    user_id: str,
    person_id: str,
    risk_level: str | None = None,
    last_contact_date: str | None = None,
) -> str:
    """
    Update persisted book fields for a person in the advisor's book.

    - person_id: UUID of the person (from get_book or add_person)
    - risk_level: green | amber | red (use green when advisor says 'healthy')
    - last_contact_date: YYYY-MM-DD or the word 'today'

    Provide at least one of risk_level or last_contact_date.
    """
    try:
        uid = UUID(user_id)
    except ValueError:
        return "Error: user_id must be a valid UUID."
    trace: list[dict[str, Any]] = []
    async with get_session_factory()() as session:
        tool = build_update_person_book_fields_tool(
            session=session,
            user_id=uid,
            sse_run_id=None,
            correlation_id="mcp",
            trace=trace,
        )
        result = await tool.ainvoke(
            {
                "person_id": person_id,
                "risk_level": risk_level,
                "last_contact_date": last_contact_date,
            }
        )
        await session.commit()
    log.info("mcp_tool_called", tool="update_person_book_fields", user_id=user_id, trace=trace)
    return str(result)
