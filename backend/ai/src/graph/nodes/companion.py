from __future__ import annotations

import datetime as dt
import re
from typing import Any
from uuid import UUID

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import StructuredTool
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field

from db.models import Commitment
from engine.sse import emit
from graph.state import CadenceState, user_message
from prompts.companion import companion_system
from prompts.intelligence import brief_shape_ok
from shared.models_registry import ModelRegistry, parse_model_overrides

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


def _plan_requests_intelligence(state: CadenceState) -> bool:
    plan = state.get("execution_plan") or {}
    if not isinstance(plan, dict):
        return False
    seq = plan.get("sequence") or []
    agents = plan.get("agentsRequired") or []
    if not isinstance(seq, list):
        seq = []
    if not isinstance(agents, list):
        agents = []
    return "intelligence" in seq or "intelligence" in agents


def _brief_followup_block(state: CadenceState) -> str:
    draft = (state.get("response") or "").strip()
    if not draft:
        return ""
    if not (_plan_requests_intelligence(state) or brief_shape_ok(draft)):
        return ""
    today = dt.date.today()
    iso = today.isoformat()
    label = today.strftime("%A, %B %d, %Y")
    return (
        f"\n\nAuthoritative today's date: {iso} ({label}). If you mention a date, use this one only.\n"
        "Intelligence draft (the user's requested daily brief — reproduce the three sections below verbatim; "
        "you may add at most one short framing sentence before it; do not invent people, events, or dates; "
        "do not replace with a different format or title line):\n\n"
        f"{draft}"
    )


def _explicit_commitment_request(text: str) -> bool:
    t = (text or "").strip()
    if not t:
        return False
    return bool(_EXPLICIT_COMMITMENT.search(t))


def _chunk_text_delta(content: Any) -> list[str]:
    if isinstance(content, str):
        return [content] if content else []
    if isinstance(content, list):
        out: list[str] = []
        for b in content:
            if isinstance(b, dict) and b.get("type") == "text":
                t = str(b.get("text") or "")
                if t:
                    out.append(t)
            elif isinstance(b, str) and b:
                out.append(b)
        return out
    if content:
        return [str(content)]
    return []


async def _stream_llm_text(llm: ChatOpenAI, messages: list[Any], sse_run_id: str | None) -> str:
    parts: list[str] = []
    async for chunk in llm.astream(messages):
        for delta in _chunk_text_delta(chunk.content):
            parts.append(delta)
            if sse_run_id:
                await emit(sse_run_id, "assistant_delta", {"delta": delta})
    return "".join(parts)


async def _emit_chunked_deltas(text: str, sse_run_id: str | None, step: int = 96) -> None:
    if not sse_run_id or not text:
        return
    for i in range(0, len(text), step):
        await emit(sse_run_id, "assistant_delta", {"delta": text[i : i + step]})


def _build_create_commitment_tool(
    *,
    session: Any,
    user_id: UUID,
    incoming: str,
    sse_run_id: str | None,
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
        if not _explicit_commitment_request(incoming):
            return (
                "Skipped: user message was not an explicit commitment request. "
                "Reply in natural language; use [PENDING_COMMIT:title] only if a soft confirm is appropriate."
            )
        raw_title = (title or "").strip()
        if not raw_title:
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
        if sse_run_id:
            await emit(sse_run_id, "commitment_created", {"id": str(row.id), "title": row.title})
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


async def _companion_with_optional_tools(
    *,
    llm: ChatOpenAI,
    system: SystemMessage,
    history: list[Any],
    msg: str,
    session: Any,
    uid: UUID,
    sse_run_id: str | None,
) -> tuple[str, float]:
    extra = 0.0
    base = [system, *history, HumanMessage(content=msg)] if history else [system, HumanMessage(content=msg)]
    if not _explicit_commitment_request(msg):
        text = await _stream_llm_text(llm, base, sse_run_id)
        return text, extra

    tool = _build_create_commitment_tool(
        session=session,
        user_id=uid,
        incoming=msg,
        sse_run_id=sse_run_id,
    )
    bound = llm.bind_tools([tool], parallel_tool_calls=False)
    ai = await bound.ainvoke(base)
    extra += 0.0002
    conv: list[Any] = base + [ai]
    if not ai.tool_calls:
        c = ai.content
        if isinstance(c, str) and c.strip():
            text = c.strip()
            await _emit_chunked_deltas(text, sse_run_id)
            return text, extra
        text = await _stream_llm_text(llm, base, sse_run_id)
        return text, extra

    guard = 0
    while ai.tool_calls and guard < 8:
        guard += 1
        for tc in ai.tool_calls:
            name = tc.get("name")
            tid = tc.get("id") or ""
            if name != "create_commitment":
                conv.append(ToolMessage(content="Unsupported tool.", tool_call_id=tid))
                continue
            args = tc.get("args") or {}
            out = await tool.ainvoke(args)
            conv.append(ToolMessage(content=str(out), tool_call_id=tid))
        ai = await bound.ainvoke(conv)
        extra += 0.0002
        conv.append(ai)
    text = await _stream_llm_text(llm, conv, sse_run_id)
    return text, extra


async def companion_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    conf = config["configurable"]
    registry: ModelRegistry = conf["registry"]
    uid = UUID(state["user_id"])
    session = conf["db"]
    overrides = parse_model_overrides(conf.get("model_overrides"))
    resolved = registry.get("companion", user_id=uid, overrides=overrides)
    model_id = resolved.model.replace("openai/", "")
    llm = ChatOpenAI(
        model=model_id,
        temperature=resolved.temperature,
        api_key=conf.get("openai_api_key") or None,
    )
    ctx = state.get("relationship_context", "")
    ctx = f"{ctx}{_brief_followup_block(state)}"
    rs = (state.get("research_summary") or "").strip()
    if rs:
        ctx = f"{ctx}\n\nResearch summary (cite [n] from citations when relevant):\n{rs}"
    cites = state.get("research_citations") or []
    cite_block = ""
    if cites:
        cite_block = "\nCitations:\n" + "\n".join(
            f"[{i+1}] {c.get('title', '')} — {c.get('url', '')}" for i, c in enumerate(cites)
        )
    rev = (state.get("revision_hint") or "").strip()
    base = companion_system(context_block=ctx, cite_block=cite_block)
    if rev:
        base = f"{base}\n\nQuality review asked for this revision: {rev}"
    system = SystemMessage(content=base)
    msg = state.get("incoming_message") or ""
    history = list(state.get("messages") or [])
    sse_run_id = (conf.get("sse_run_id") or "").strip() or None
    if rev:
        invoke_msgs = [
            system,
            *history,
            HumanMessage(content="Revise your previous assistant reply using the quality note above."),
        ]
        text = await _stream_llm_text(llm, invoke_msgs, sse_run_id)
        return {
            "response": text,
            "from_companion_chain": True,
            "messages": [AIMessage(content=text)],
            "cost_usd": state.get("cost_usd", 0.0) + 0.0002,
        }
    text, extra = await _companion_with_optional_tools(
        llm=llm,
        system=system,
        history=history,
        msg=msg,
        session=session,
        uid=uid,
        sse_run_id=sse_run_id,
    )
    return {
        "response": text,
        "from_companion_chain": True,
        "messages": [user_message(msg), AIMessage(content=text)],
        "cost_usd": state.get("cost_usd", 0.0) + 0.0002 + extra,
    }
