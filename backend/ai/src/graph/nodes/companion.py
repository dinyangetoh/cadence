from __future__ import annotations

import datetime as dt
from typing import Any
from uuid import UUID

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI
from pydantic import BaseModel

from engine.sse import emit
from graph.book_context import build_book_view
from graph.companion_tools import build_companion_tool_list
from graph.state import CadenceState, user_message
from prompts.companion import companion_system
from prompts.intelligence import brief_shape_ok
from shared.models_registry import ModelRegistry, parse_model_overrides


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


def _cite_block_from_state(state: CadenceState) -> str:
    cites = state.get("research_citations") or []
    if not cites:
        return ""
    return "\nCitations:\n" + "\n".join(
        f"[{i+1}] {c.get('title', '')} — {c.get('url', '')}" for i, c in enumerate(cites)
    )


def _relationship_block_from_state(state: CadenceState, relationship_ctx: str) -> str:
    ctx = relationship_ctx
    ctx = f"{ctx}{_brief_followup_block(state)}"
    rs = (state.get("research_summary") or "").strip()
    if rs:
        ctx = f"{ctx}\n\nResearch summary (cite [n] from citations when relevant):\n{rs}"
    return ctx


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


def _person_book_fields_updated_ok(trace: list[dict[str, Any]]) -> bool:
    return any(
        e.get("tool_name") == "update_person_book_fields" and e.get("ok") is True for e in trace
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
    state: CadenceState,
) -> tuple[str, float, list[dict[str, Any]], dict[str, Any] | None]:
    extra = 0.0
    trace: list[dict[str, Any]] = []
    correlation_id = (state.get("correlation_id") or "").strip() or "unknown"
    plan = state.get("execution_plan") if isinstance(state.get("execution_plan"), dict) else None

    tools = build_companion_tool_list(
        session=session,
        user_id=uid,
        incoming_message=msg,
        sse_run_id=sse_run_id,
        correlation_id=correlation_id,
        execution_plan=plan,
        trace=trace,
    )
    base = [system, *history, HumanMessage(content=msg)] if history else [system, HumanMessage(content=msg)]

    if not tools:
        text = await _stream_llm_text(llm, base, sse_run_id)
        return text, extra, [], None

    bound = llm.bind_tools(tools, parallel_tool_calls=False)
    ai = await bound.ainvoke(base)
    extra += 0.0002
    conv: list[Any] = base + [ai]
    tools_by_name = {t.name: t for t in tools}

    if not ai.tool_calls:
        c = ai.content
        if isinstance(c, str) and c.strip():
            text = c.strip()
            await _emit_chunked_deltas(text, sse_run_id)
            return text, extra, trace, None
        text = await _stream_llm_text(llm, base, sse_run_id)
        return text, extra, trace, None

    guard = 0
    while ai.tool_calls and guard < 8:
        guard += 1
        for tc in ai.tool_calls:
            name = tc.get("name")
            tid = tc.get("id") or ""
            tool = tools_by_name.get(str(name))
            if tool is None:
                conv.append(ToolMessage(content="Unsupported tool.", tool_call_id=tid))
                trace.append(
                    {
                        "tool_name": str(name),
                        "ok": False,
                        "error": "unsupported",
                        "person_id": None,
                        "commitment_id": None,
                    }
                )
                continue
            args = tc.get("args") or {}
            if isinstance(args, BaseModel):
                args = args.model_dump()
            out = await tool.ainvoke(args)
            conv.append(ToolMessage(content=str(out), tool_call_id=tid))
        ai = await bound.ainvoke(conv)
        extra += 0.0002
        conv.append(ai)

    refreshed: tuple[str, list[dict[str, Any]]] | None = None
    if _person_book_fields_updated_ok(trace):
        refreshed = await build_book_view(session, uid, recall_lines=None)
        fresh_ctx, _fresh_refs = refreshed
        cite = _cite_block_from_state(state)
        block = _relationship_block_from_state(state, fresh_ctx)
        rev = (state.get("revision_hint") or "").strip()
        content = companion_system(context_block=block, cite_block=cite)
        if rev:
            content = f"{content}\n\nQuality review asked for this revision: {rev}"
        conv[0] = SystemMessage(content=content)

    text = await _stream_llm_text(llm, conv, sse_run_id)
    ctx_updates: dict[str, Any] | None = None
    if refreshed is not None:
        fc, fr = refreshed
        ctx_updates = {"relationship_context": fc, "relevant_people": fr}
    return text, extra, trace, ctx_updates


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
    ctx = _relationship_block_from_state(state, ctx)
    cite_block = _cite_block_from_state(state)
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
            "companion_tool_trace": [],
        }
    text, extra, tool_trace, ctx_updates = await _companion_with_optional_tools(
        llm=llm,
        system=system,
        history=history,
        msg=msg,
        session=session,
        uid=uid,
        sse_run_id=sse_run_id,
        state=state,
    )
    out: dict[str, Any] = {
        "response": text,
        "from_companion_chain": True,
        "messages": [user_message(msg), AIMessage(content=text)],
        "cost_usd": state.get("cost_usd", 0.0) + 0.0002 + extra,
        "companion_tool_trace": tool_trace,
    }
    if ctx_updates:
        out["relationship_context"] = ctx_updates["relationship_context"]
        out["relevant_people"] = ctx_updates["relevant_people"]
    return out
