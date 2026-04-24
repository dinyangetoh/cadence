from __future__ import annotations

from decimal import Decimal
from typing import Any
from uuid import UUID

import structlog
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from db.models import Person
from db.repos.people import find_person_by_name_ci
from engine.sse import emit
from graph.tools._base import _append_trace, _emit_tool_executed

log = structlog.get_logger()


def build_add_person_tool(
    *,
    session: Any,
    user_id: UUID,
    sse_run_id: str | None,
    correlation_id: str,
    trace: list[dict[str, Any]],
) -> StructuredTool:
    class AddPersonArgs(BaseModel):
        name: str = Field(description="Full name of the person to add.")
        relationship_type: str | None = Field(
            default="client",
            description="One of: client, prospect, friend, other. Default: client.",
        )
        aum_usd: float | None = Field(
            default=None,
            description="Assets under management in USD. Convert shorthand: $677K → 677000, $1.2M → 1200000.",
        )
        priority: str | None = Field(
            default="medium",
            description="One of: high, medium, low. Default: medium.",
        )
        contact_cadence_days: int | None = Field(
            default=30,
            description="How frequently to reach out, in days. Default 30 for clients.",
        )
        notes: str | None = Field(
            default=None,
            description="Role, company, context, or anything else relevant. Include job title and employer here.",
        )
        risk_level: str | None = Field(
            default=None,
            description="Book risk: green, amber, or red. Omit if not yet known.",
        )

    async def _add_person(
        name: str,
        relationship_type: str | None = "client",
        aum_usd: float | None = None,
        priority: str | None = "medium",
        contact_cadence_days: int | None = 30,
        notes: str | None = None,
        risk_level: str | None = None,
    ) -> str:
        clean_name = (name or "").strip()
        if not clean_name:
            _append_trace(trace, tool_name="add_person", ok=False, error="empty_name")
            log.info("companion_tool", tool_name="add_person", ok=False, user_id=str(user_id), reason="empty_name")
            await _emit_tool_executed(sse_run_id, tool_name="add_person", ok=False, error="empty_name")
            return "Error: name is required."
        existing = await find_person_by_name_ci(session, user_id, clean_name)
        if existing:
            pid = str(existing.id)
            _append_trace(trace, tool_name="add_person", ok=False, error="duplicate_name", person_id=pid)
            log.info(
                "companion_tool",
                tool_name="add_person",
                ok=False,
                user_id=str(user_id),
                reason="duplicate_name",
                person_id=pid,
            )
            await _emit_tool_executed(
                sse_run_id, tool_name="add_person", ok=False, error="duplicate_name", person_id=pid
            )
            return (
                f"A person named '{existing.name}' already exists (id={existing.id}). "
                "Use update_person_book_fields to update their record instead."
            )
        rt = (relationship_type or "client").lower()
        if rt not in ("client", "prospect", "friend", "other"):
            rt = "client"
        pr = (priority or "medium").lower()
        if pr not in ("low", "medium", "high"):
            pr = "medium"
        cadence = max(1, int(contact_cadence_days or 30))
        aum: Decimal | None = None
        if aum_usd is not None:
            try:
                aum = Decimal(str(aum_usd)).quantize(Decimal("0.01"))
            except Exception:
                aum = None
        rl = (risk_level or "").strip().lower() or None
        if rl == "healthy":
            rl = "green"
        if rl is not None and rl not in ("green", "amber", "red"):
            rl = None
        row = Person(
            user_id=user_id,
            name=clean_name[:255],
            relationship_type=rt,
            priority=pr,
            contact_cadence_days=cadence,
            aum_usd=aum,
            risk_level=rl,
            notes=(notes or None),
        )
        session.add(row)
        await session.flush()
        pid = str(row.id)
        _append_trace(trace, tool_name="add_person", ok=True, person_id=pid)
        log.info(
            "companion_tool",
            tool_name="add_person",
            ok=True,
            user_id=str(user_id),
            correlation_id=correlation_id,
            person_id=pid,
        )
        if sse_run_id:
            await emit(sse_run_id, "person_added", {"id": pid, "name": row.name})
        await _emit_tool_executed(sse_run_id, tool_name="add_person", ok=True, person_id=pid)
        parts = [f"Added {row.name} (id={row.id}) as a {rt}."]
        if aum:
            parts.append(f"AUM: ${int(aum):,}.")
        parts.append(f"Priority: {pr}, cadence: {cadence} days.")
        if notes:
            parts.append(f"Notes: {notes[:200]}")
        parts.append("Use this person_id as related_person_id in create_commitment.")
        return " ".join(parts)

    return StructuredTool.from_function(
        name="add_person",
        description=(
            "Add a new person or client to the advisor's book. Extract all available details from "
            "the conversation: name, AUM, role/company → notes, priority, relationship type. "
            "Use defaults for anything not mentioned (relationship_type=client, priority=medium, "
            "cadence=30 days). Returns the new person_id for linking commitments."
        ),
        coroutine=_add_person,
        args_schema=AddPersonArgs,
    )
