from __future__ import annotations

import datetime as dt
from typing import Any
from uuid import UUID

import structlog
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from db.repos.people import find_person_by_id
from engine.sse import emit
from graph.tools._base import _append_trace, _emit_tool_executed

log = structlog.get_logger()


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
                trace, tool_name="update_person_book_fields", ok=False, error="person_not_found", person_id=pid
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
                sse_run_id, tool_name="update_person_book_fields", ok=False, person_id=pid, error="person_not_found"
            )
            return "Error: person not found for this account."

        rl = (risk_level or "").strip().lower() or None
        if rl == "healthy":
            rl = "green"
        if rl is not None and rl not in ("green", "amber", "red"):
            _append_trace(
                trace, tool_name="update_person_book_fields", ok=False, error="invalid_risk_level", person_id=pid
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
                sse_run_id, tool_name="update_person_book_fields", ok=False, person_id=pid, error="invalid_risk_level"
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
                trace, tool_name="update_person_book_fields", ok=False, error="no_fields", person_id=pid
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
                sse_run_id, tool_name="update_person_book_fields", ok=False, person_id=pid, error="no_fields"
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
