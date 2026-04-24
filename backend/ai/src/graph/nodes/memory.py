from __future__ import annotations

import json
import re
import uuid
from typing import Any
from uuid import UUID

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from sqlalchemy import delete, select

from db.models import EmbeddingRow, Person
from db.repos.people import find_person_by_name_ci
from graph.relationship_context import build_book_view
from graph.state import CadenceState
from prompts.memory import PEOPLE_EXTRACTION_SYSTEM
from shared.models_registry import ModelRegistry, parse_model_overrides

_NS = uuid.UUID("6ba7b810-9dad-11d1-80b4-00c04fd430c8")

# Only recall prior turns whose embedding is meaningfully close to the current message.
# pgvector cosine_distance: 0 = identical, 1 = orthogonal (for normalised OpenAI embeddings).
_RECALL_DISTANCE_THRESHOLD = 0.5

_GENERIC_NAME_DENY = frozenset(
    {
        "boyfriend",
        "girlfriend",
        "husband",
        "wife",
        "partner",
        "spouse",
        "fiance",
        "fiancee",
        "mom",
        "dad",
        "mother",
        "father",
        "parents",
        "son",
        "daughter",
        "brother",
        "sister",
        "bf",
        "gf",
    }
)

_REMINDER_OR_COMMIT = re.compile(
    r"(?i)\b(remind me|reminder|don'?t forget|add\s+(a\s+)?commitment|create\s+(a\s+)?commitment|"
    r"record\s+(a\s+)?commitment|new\s+commitment|commitment\s*:|i\s+should\s+(really\s+)?call|"
    r"tomorrow\s+morning|next\s+week)\b"
)


def _normalized_person_key(name: str) -> str:
    return re.sub(r"^(my|the)\s+", "", name.strip().lower())


def _filter_extracted_people(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for it in items:
        raw = str(it.get("name", "")).strip()
        if not raw:
            continue
        key = _normalized_person_key(raw)
        if key in _GENERIC_NAME_DENY:
            continue
        out.append(it)
    return out


def _should_skip_people_extraction(state: CadenceState, msg: str) -> bool:
    plan = state.get("execution_plan") or {}
    if isinstance(plan, dict):
        intent = str(plan.get("primaryIntent", "")).lower()
        for token in ("commit", "remind", "task", "todo"):
            if token in intent:
                return True
    return bool(_REMINDER_OR_COMMIT.search(msg))


def _turn_source_id(user_id: UUID, correlation_id: str) -> uuid.UUID:
    return uuid.uuid5(_NS, f"{user_id}:{correlation_id}")


async def _extract_people_from_message(
    *,
    message: str,
    registry: ModelRegistry,
    openai_key: str | None,
    overrides: dict,
    user_id: UUID,
) -> list[dict[str, Any]]:
    resolved = registry.get("memory", user_id=user_id, overrides=overrides)
    model_id = resolved.model.replace("openai/", "")
    llm = ChatOpenAI(
        model=model_id,
        temperature=0,
        api_key=openai_key,
        model_kwargs={"response_format": {"type": "json_object"}},
    )
    system = SystemMessage(content=PEOPLE_EXTRACTION_SYSTEM)
    resp = await llm.ainvoke([system, HumanMessage(content=message[:4000])])
    raw = resp.content if isinstance(resp.content, str) else str(resp.content)
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return []
    people = data.get("people")
    if not isinstance(people, list):
        return []
    out: list[dict[str, Any]] = []
    for p in people:
        if not isinstance(p, dict):
            continue
        name = str(p.get("name", "")).strip()
        if not name:
            continue
        out.append(
            {
                "name": name,
                "relationship_type": str(p.get("relationship_type", "friend")).strip() or "friend",
                "notes_snippet": (str(p.get("notes_snippet", "")).strip() or None),
            }
        )
    return out


async def _apply_person_upserts(
    session,
    user_id: UUID,
    items: list[dict[str, Any]],
) -> None:
    for item in items:
        name = item["name"]
        existing = await find_person_by_name_ci(session, user_id, name)
        rt = item.get("relationship_type", "friend")
        if rt not in ("friend", "family", "colleague", "other"):
            rt = "friend"
        notes_snippet = item.get("notes_snippet")
        if existing:
            existing.relationship_type = rt
            if notes_snippet:
                prev = (existing.notes or "").strip()
                existing.notes = f"{prev}\n{notes_snippet}".strip() if prev else notes_snippet
        else:
            session.add(
                Person(
                    user_id=user_id,
                    name=name.strip(),
                    relationship_type=rt,
                    notes=notes_snippet,
                )
            )


async def memory_node(state: CadenceState, config: RunnableConfig) -> dict[str, Any]:
    session = config["configurable"]["db"]
    conf = config.get("configurable", {})
    registry: ModelRegistry = conf["registry"]
    uid = UUID(state["user_id"])
    overrides = parse_model_overrides(conf.get("model_overrides"))
    api_key = conf.get("openai_api_key") or None

    msg = (state.get("incoming_message") or "").strip()
    channel = state.get("channel", "web")
    cost = state.get("cost_usd", 0.0)

    correlation_id = state.get("correlation_id") or str(uuid.uuid4())
    turn_id = _turn_source_id(uid, correlation_id)
    recall_lines: list[str] = []

    if msg and api_key and channel not in ("cron_brief", "cron_nudge"):
        emb_model = registry.embedding_model().replace("openai/", "")
        embedder = OpenAIEmbeddings(model=emb_model, api_key=api_key)
        vec = await embedder.aembed_query(msg[:8000])
        cost += 0.00002

        await session.execute(
            delete(EmbeddingRow).where(
                EmbeddingRow.user_id == uid,
                EmbeddingRow.source_type == "chat_turn",
                EmbeddingRow.source_id == turn_id,
            )
        )
        session.add(
            EmbeddingRow(
                user_id=uid,
                source_type="chat_turn",
                source_id=turn_id,
                content=msg[:8000],
                embedding=vec,
            )
        )

        if len(msg) > 12 and not _should_skip_people_extraction(state, msg):
            extracted = await _extract_people_from_message(
                message=msg,
                registry=registry,
                openai_key=api_key,
                overrides=overrides,
                user_id=uid,
            )
            extracted = _filter_extracted_people(extracted)
            if extracted:
                await _apply_person_upserts(session, uid, extracted)
            cost += 0.0002

        await session.flush()

        sim = await session.execute(
            select(EmbeddingRow)
            .where(
                EmbeddingRow.user_id == uid,
                EmbeddingRow.source_id != turn_id,
                EmbeddingRow.embedding.cosine_distance(vec) < _RECALL_DISTANCE_THRESHOLD,
            )
            .order_by(EmbeddingRow.embedding.cosine_distance(vec))
            .limit(4)
        )
        for row in sim.scalars().all():
            if row.content and row.content.strip() != msg.strip():
                recall_lines.append(f"- prior note: {row.content[:280]}")

    ctx, refs = await build_book_view(session, uid, recall_lines=recall_lines or None)
    return {
        "relationship_context": ctx,
        "relevant_people": refs,
        "cost_usd": cost,
    }
