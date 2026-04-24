from __future__ import annotations

from typing import Any

from engine.sse import emit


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
    payload: dict[str, Any] = {"tool_name": tool_name, "ok": ok}
    if person_id:
        payload["person_id"] = person_id
    if commitment_id:
        payload["commitment_id"] = commitment_id
    if error:
        payload["error"] = error[:200]
    await emit(sse_run_id, "tool_executed", payload)
