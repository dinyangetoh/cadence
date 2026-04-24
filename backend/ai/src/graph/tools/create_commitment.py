from __future__ import annotations

import datetime as dt
from typing import Any
from uuid import UUID

import structlog
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from db.models import Commitment
from engine.sse import emit
from graph.tools._base import _append_trace, _emit_tool_executed

log = structlog.get_logger()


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
