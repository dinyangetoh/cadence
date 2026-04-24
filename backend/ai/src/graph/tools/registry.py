from __future__ import annotations

import re
from typing import Any
from uuid import UUID

from langchain_core.tools import StructuredTool

from graph.tools.add_person import build_add_person_tool
from graph.tools.create_commitment import build_create_commitment_tool
from graph.tools.update_person import build_update_person_book_fields_tool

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
