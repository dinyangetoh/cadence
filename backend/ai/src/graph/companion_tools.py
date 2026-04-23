from __future__ import annotations

import datetime as dt
import re
from decimal import Decimal
from typing import Any
from uuid import UUID

import structlog
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from db.models import Commitment, Person
from db.repos.people import find_person_by_id, find_person_by_name_ci
from engine.sse import emit

log = structlog.get_logger()

_EXPLICIT_COMMITMENT = re.compile(
    r"(?is)\b("
    r"add\s+as\s+(a\s+)?commitment\b|"
    r"add\s+(a\s+)?commitment\b|"
    r"create\s+(a\s+)?commitment\b|"
    r"record\s+(a\s+)?commitment\b|"
    r"new\s+commitment\b|"
    r"commitment\s*:\s*\S+"
    r")"
)

_BOOK_TOOL_HINT = re.compile(
    r"(?is)\b("
    r"update\s+(the\s+)?books?\b|"
    r"book\s+risk\b|"
    r"\brisk\b.*\b(green|amber|red|healthy)\b|"
    r"\b(healthy|green|amber|red)\b.*\b(book|risk|client|person)\b|"
    r"last\s*contact\b|"
    r"mark\b.*\bcontact(ed)?\b|"
    r"log\b.*\b(contact|touch|call|meeting)\b"
    r")\b"
)


def explicit_commitment_request(text: str) -> bool:
    t = (text or "").strip()
    if not t:
        return False
    return bool(_EXPLICIT_COMMITMENT.search(t))


def book_mutation_heuristic(text: str) -> bool:
    t = (text or "").strip()
    if not t:
        return False
    return bool(_BOOK_TOOL_HINT.search(t))


def primary_intent_suggests_book_tools(plan: dict[str, Any] | None) -> bool:
    if not isinstance(plan, dict):
        return False
    intent = str(plan.get("primaryIntent", "")).lower()
    for token in ("update_book", "update_books", "log_contact", "record_contact", "catch_up"):
        if token in intent:
            return True
    return False


def _append_trace(
    trace: list[dict[str, Any]],
    *,
    tool_name: str,
    ok: bool,
    error: str | None = None,
    person_id: str | None = None,
    commitment_id: str | None = None,
) -> None:
    trace.append(
        {
            "tool_name": tool_name,
            "ok": ok,
            "error": error,
            "person_id": person_id,
            "commitment_id": commitment_id,
        }
    )


async def _emit_tool_executed(
    sse_run_id: str | None,
    *,
    tool_name: str,
    ok: bool,
    person_id: str | None = None,
    commitment_id: str | None = None,
    error: str | None = None,
) -> None:
    if not sse_run_id:
        return
    payload: dict[str, Any] = {
        "tool_name": tool_name,
        "ok": ok,
    }
    if person_id:
        payload["person_id"] = person_id
    if commitment_id:
        payload["commitment_id"] = commitment_id
    if error:
        payload["error"] = error[:200]
    await emit(sse_run_id, "tool_executed", payload)


def build_create_commitment_tool(
    *,
    session: Any,
    user_id: UUID,
    sse_run_id: str | None,
    correlation_id: str,
    trace: list[dict[str, Any]],
) -> StructuredTool:
    class CreateCommitmentArgs(BaseModel):
        title: str = Field(description="Concrete commitment title (what to do).")
        due_date: str | None = Field(
            default=None,
            description="Optional due date as YYYY-MM-DD; omit if unknown.",
        )
        priority: str | None = Field(default="medium", description="One of: low, medium, high.")
        notes: str | None = Field(default=None, description="Optional short notes.")
        related_person_id: str | None = Field(
            default=None,
            description="UUID of a person this commitment is about. Pass the id returned by add_person.",
        )

    async def _create_commitment(
        title: str,
        due_date: str | None = None,
        priority: str | None = "medium",
        notes: str | None = None,
        related_person_id: str | None = None,
    ) -> str:
        raw_title = (title or "").strip()
        if not raw_title:
            _append_trace(trace, tool_name="create_commitment", ok=False, error="empty_title")
            log.info(
                "companion_tool",
                tool_name="create_commitment",
                ok=False,
                user_id=str(user_id),
                correlation_id=correlation_id,
                reason="empty_title",
            )
            await _emit_tool_executed(sse_run_id, tool_name="create_commitment", ok=False, error="empty_title")
            return "Error: title is empty."
        pr = (priority or "medium").lower()
        if pr not in ("low", "medium", "high"):
            pr = "medium"
        due: dt.date | None = None
        if due_date:
            ds = str(due_date).strip()[:32]
            try:
                due = dt.date.fromisoformat(ds)
            except ValueError:
                due = None
        rp_ids: list[UUID] | None = None
        if related_person_id:
            try:
                rp_ids = [UUID(related_person_id.strip())]
            except ValueError:
                pass
        row = Commitment(
            user_id=user_id,
            title=raw_title[:512],
            type="personal",
            priority=pr,
            due_date=due,
            notes=(notes or None),
            related_person_ids=rp_ids,
        )
        session.add(row)
        await session.flush()
        cid = str(row.id)
        _append_trace(trace, tool_name="create_commitment", ok=True, commitment_id=cid)
        log.info(
            "companion_tool",
            tool_name="create_commitment",
            ok=True,
            user_id=str(user_id),
            correlation_id=correlation_id,
            commitment_id=cid,
        )
        if sse_run_id:
            await emit(sse_run_id, "commitment_created", {"id": cid, "title": row.title})
        await _emit_tool_executed(sse_run_id, tool_name="create_commitment", ok=True, commitment_id=cid)
        return f"Created commitment {row.id} (status open). Mention it briefly in your reply."

    return StructuredTool.from_function(
        name="create_commitment",
        description=(
            "Persist a new open commitment. Only when the user explicitly asked to add/create/record "
            "a commitment with a clear task; otherwise the tool will refuse."
        ),
        coroutine=_create_commitment,
        args_schema=CreateCommitmentArgs,
    )


def build_update_person_book_fields_tool(
    *,
    session: Any,
    user_id: UUID,
    sse_run_id: str | None,
    correlation_id: str,
    trace: list[dict[str, Any]],
) -> StructuredTool:
    class UpdatePersonBookArgs(BaseModel):
        person_id: str = Field(description="UUID of the person from context (id=… in the relationship list).")
        risk_level: str | None = Field(
            default=None,
            description="Book risk: green, amber, or red. Use green when the user says healthy for the book.",
        )
        last_contact_date: str | None = Field(
            default=None,
            description='Set last touch date as YYYY-MM-DD or the literal "today".',
        )

    async def _update_person_book_fields(
        person_id: str,
        risk_level: str | None = None,
        last_contact_date: str | None = None,
    ) -> str:
        pid = (person_id or "").strip()
        try:
            p_uuid = UUID(pid)
        except ValueError:
            _append_trace(trace, tool_name="update_person_book_fields", ok=False, error="invalid_person_id")
            log.info(
                "companion_tool",
                tool_name="update_person_book_fields",
                ok=False,
                user_id=str(user_id),
                correlation_id=correlation_id,
                reason="invalid_person_id",
            )
            await _emit_tool_executed(
                sse_run_id, tool_name="update_person_book_fields", ok=False, error="invalid_person_id"
            )
            return "Error: person_id must be a valid UUID present in your book context."
        person = await find_person_by_id(session, user_id, p_uuid)
        if not person:
            _append_trace(
                trace,
                tool_name="update_person_book_fields",
                ok=False,
                error="person_not_found",
                person_id=pid,
            )
            log.info(
                "companion_tool",
                tool_name="update_person_book_fields",
                ok=False,
                user_id=str(user_id),
                correlation_id=correlation_id,
                person_id=pid,
                reason="person_not_found",
            )
            await _emit_tool_executed(
                sse_run_id,
                tool_name="update_person_book_fields",
                ok=False,
                person_id=pid,
                error="person_not_found",
            )
            return "Error: person not found for this account."

        rl = (risk_level or "").strip().lower() or None
        if rl == "healthy":
            rl = "green"
        if rl is not None and rl not in ("green", "amber", "red"):
            _append_trace(
                trace,
                tool_name="update_person_book_fields",
                ok=False,
                error="invalid_risk_level",
                person_id=pid,
            )
            log.info(
                "companion_tool",
                tool_name="update_person_book_fields",
                ok=False,
                user_id=str(user_id),
                correlation_id=correlation_id,
                person_id=pid,
                reason="invalid_risk_level",
            )
            await _emit_tool_executed(
                sse_run_id,
                tool_name="update_person_book_fields",
                ok=False,
                person_id=pid,
                error="invalid_risk_level",
            )
            return "Error: risk_level must be green, amber, or red."

        lcd_raw = (last_contact_date or "").strip()
        lcd: dt.date | None = None
        if lcd_raw:
            if lcd_raw.lower() == "today":
                lcd = dt.date.today()
            else:
                try:
                    lcd = dt.date.fromisoformat(lcd_raw[:32])
                except ValueError:
                    _append_trace(
                        trace,
                        tool_name="update_person_book_fields",
                        ok=False,
                        error="invalid_last_contact_date",
                        person_id=pid,
                    )
                    log.info(
                        "companion_tool",
                        tool_name="update_person_book_fields",
                        ok=False,
                        user_id=str(user_id),
                        correlation_id=correlation_id,
                        person_id=pid,
                        reason="invalid_last_contact_date",
                    )
                    await _emit_tool_executed(
                        sse_run_id,
                        tool_name="update_person_book_fields",
                        ok=False,
                        person_id=pid,
                        error="invalid_last_contact_date",
                    )
                    return "Error: last_contact_date must be YYYY-MM-DD or today."

        if rl is None and lcd is None:
            _append_trace(
                trace,
                tool_name="update_person_book_fields",
                ok=False,
                error="no_fields",
                person_id=pid,
            )
            log.info(
                "companion_tool",
                tool_name="update_person_book_fields",
                ok=False,
                user_id=str(user_id),
                correlation_id=correlation_id,
                person_id=pid,
                reason="no_fields",
            )
            await _emit_tool_executed(
                sse_run_id,
                tool_name="update_person_book_fields",
                ok=False,
                person_id=pid,
                error="no_fields",
            )
            return "Error: provide at least one of risk_level or last_contact_date."

        if rl is not None:
            person.risk_level = rl
        if lcd is not None:
            person.last_contact_date = lcd
        await session.flush()
        _append_trace(trace, tool_name="update_person_book_fields", ok=True, person_id=pid)
        log.info(
            "companion_tool",
            tool_name="update_person_book_fields",
            ok=True,
            user_id=str(user_id),
            correlation_id=correlation_id,
            person_id=pid,
        )
        if sse_run_id:
            await emit(sse_run_id, "person_updated", {"id": pid})
        await _emit_tool_executed(sse_run_id, tool_name="update_person_book_fields", ok=True, person_id=pid)
        parts = [f"Updated person {person.name} ({person.id})."]
        if rl is not None:
            parts.append(f"book risk is now {rl}.")
        if lcd is not None:
            parts.append(f"last_contact_date set to {lcd.isoformat()}.")
        return " ".join(parts)

    return StructuredTool.from_function(
        name="update_person_book_fields",
        description=(
            "Update persisted book fields for one person: book risk (green/amber/red) and/or last contact date. "
            "Requires person_id UUID from context. Contact health in the UI is derived from last_contact_date — "
            "updating last contact can move cadence health to ok/due/overdue."
        ),
        coroutine=_update_person_book_fields,
        args_schema=UpdatePersonBookArgs,
    )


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
            description=(
                "Assets under management in USD. Convert shorthand: $677K → 677000, $1.2M → 1200000."
            ),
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


def build_companion_tool_list(
    *,
    session: Any,
    user_id: UUID,
    sse_run_id: str | None,
    correlation_id: str,
    trace: list[dict[str, Any]],
) -> list[StructuredTool]:
    return [
        build_add_person_tool(
            session=session,
            user_id=user_id,
            sse_run_id=sse_run_id,
            correlation_id=correlation_id,
            trace=trace,
        ),
        build_create_commitment_tool(
            session=session,
            user_id=user_id,
            sse_run_id=sse_run_id,
            correlation_id=correlation_id,
            trace=trace,
        ),
        build_update_person_book_fields_tool(
            session=session,
            user_id=user_id,
            sse_run_id=sse_run_id,
            correlation_id=correlation_id,
            trace=trace,
        ),
    ]
