from __future__ import annotations

import datetime as dt
import re
from typing import Any
from uuid import UUID

import structlog
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from db.models import Commitment
from db.repos.people import find_person_by_id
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
    incoming: str,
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

    async def _create_commitment(
        title: str,
        due_date: str | None = None,
        priority: str | None = "medium",
        notes: str | None = None,
    ) -> str:
        if not explicit_commitment_request(incoming):
            msg = (
                "Skipped: user message was not an explicit commitment request. "
                "Reply in natural language; use [PENDING_COMMIT:title] only if a soft confirm is appropriate."
            )
            _append_trace(trace, tool_name="create_commitment", ok=False, error="not_explicit_request")
            log.info(
                "companion_tool",
                tool_name="create_commitment",
                ok=False,
                user_id=str(user_id),
                correlation_id=correlation_id,
                reason="not_explicit_request",
            )
            await _emit_tool_executed(sse_run_id, tool_name="create_commitment", ok=False, error="not_explicit_request")
            return msg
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
        row = Commitment(
            user_id=user_id,
            title=raw_title[:512],
            type="personal",
            priority=pr,
            due_date=due,
            notes=(notes or None),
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


def build_companion_tool_list(
    *,
    session: Any,
    user_id: UUID,
    incoming_message: str,
    sse_run_id: str | None,
    correlation_id: str,
    execution_plan: dict[str, Any] | None,
    trace: list[dict[str, Any]],
) -> list[StructuredTool]:
    want_commit = explicit_commitment_request(incoming_message)
    want_book = book_mutation_heuristic(incoming_message) or primary_intent_suggests_book_tools(execution_plan)
    tools: list[StructuredTool] = []
    if want_commit:
        tools.append(
            build_create_commitment_tool(
                session=session,
                user_id=user_id,
                incoming=incoming_message,
                sse_run_id=sse_run_id,
                correlation_id=correlation_id,
                trace=trace,
            )
        )
    if want_book:
        tools.append(
            build_update_person_book_fields_tool(
                session=session,
                user_id=user_id,
                sse_run_id=sse_run_id,
                correlation_id=correlation_id,
                trace=trace,
            )
        )
    return tools
