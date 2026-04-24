from __future__ import annotations

import uuid
from datetime import date, datetime, time
from decimal import Decimal
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    BigInteger,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    Time,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlmodel import Field, Relationship, SQLModel


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    email: str = Field(sa_column=Column(String(320), unique=True, index=True, nullable=False))
    password_hash: str = Field(sa_column=Column(Text, nullable=False))
    telegram_id: int | None = Field(
        default=None, sa_column=Column(BigInteger, unique=True, nullable=True)
    )
    timezone: str = Field(default="UTC", sa_column=Column(String(64), server_default="UTC"))
    brief_time: time = Field(
        default=time(7, 30),
        sa_column=Column(Time, server_default="07:30:00"),
    )
    created_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )
    updated_at: datetime = Field(
        sa_column=Column(
            DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
        )
    )

    settings_rel: UserSettings = Relationship(back_populates="user")


class UserSettings(SQLModel, table=True):
    __tablename__ = "user_settings"

    user_id: uuid.UUID = Field(
        sa_column=Column(
            UUID(as_uuid=True),
            ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
    )
    model_overrides: dict = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default="{}"),
    )
    inbox_prefs: dict = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default="{}"),
    )
    updated_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )

    user: User = Relationship(back_populates="settings_rel")


class Person(SQLModel, table=True):
    __tablename__ = "people"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    name: str = Field(sa_column=Column(String(255), nullable=False))
    relationship_type: str = Field(
        default="friend", sa_column=Column(String(64), server_default="friend")
    )
    priority: str = Field(default="medium", sa_column=Column(String(32), server_default="medium"))
    contact_cadence_days: int = Field(default=14, sa_column=Column(Integer, server_default="14"))
    last_contact_date: date | None = Field(default=None, sa_column=Column(Date, nullable=True))
    aum_usd: Decimal | None = Field(default=None, sa_column=Column(Numeric(14, 2), nullable=True))
    risk_level: str | None = Field(default=None, sa_column=Column(String(16), nullable=True))
    life_event_notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    cultural_context: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    renewal_date: date | None = Field(default=None, sa_column=Column(Date, nullable=True))
    created_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )
    updated_at: datetime = Field(
        sa_column=Column(
            DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
        )
    )


class Interaction(SQLModel, table=True):
    __tablename__ = "interactions"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    person_id: uuid.UUID = Field(foreign_key="people.id")
    channel: str = Field(default="telegram", sa_column=Column(String(32), server_default="telegram"))
    summary: str = Field(sa_column=Column(Text, nullable=False))
    sentiment: str | None = Field(default=None, sa_column=Column(String(32), nullable=True))
    occurred_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )
    created_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )


class Commitment(SQLModel, table=True):
    __tablename__ = "commitments"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    title: str = Field(sa_column=Column(String(512), nullable=False))
    type: str = Field(default="personal", sa_column=Column(String(64), server_default="personal"))
    priority: str = Field(default="medium", sa_column=Column(String(32), server_default="medium"))
    due_date: date | None = Field(default=None, sa_column=Column(Date, nullable=True))
    related_person_ids: list[uuid.UUID] | None = Field(
        default=None, sa_column=Column(ARRAY(UUID(as_uuid=True)), nullable=True)
    )
    status: str = Field(default="open", sa_column=Column(String(32), server_default="open"))
    notes: str | None = Field(default=None, sa_column=Column(Text, nullable=True))


class CalendarConnection(SQLModel, table=True):
    __tablename__ = "calendar_connections"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    provider: str = Field(default="google", sa_column=Column(String(32), server_default="google"))
    refresh_token_encrypted: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    scope: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    expires_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True), nullable=True))


class NudgeLog(SQLModel, table=True):
    __tablename__ = "nudge_log"
    __table_args__ = (UniqueConstraint("user_id", "day", "kind", name="uq_nudge_user_day_kind"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    day: date = Field(sa_column=Column(Date, nullable=False))
    kind: str = Field(sa_column=Column(String(64), nullable=False))
    payload: dict | None = Field(default=None, sa_column=Column(JSONB, nullable=True))
    sent_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )


class ChatThread(SQLModel, table=True):
    __tablename__ = "chat_threads"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    channel: str = Field(default="web", sa_column=Column(String(32), server_default="web"))
    title: str | None = Field(default=None, sa_column=Column(String(255), nullable=True))
    last_message_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    created_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )


class AgentRun(SQLModel, table=True):
    __tablename__ = "agent_runs"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    channel: str = Field(sa_column=Column(String(32), nullable=False))
    correlation_id: str = Field(sa_column=Column(String(64), nullable=False))
    langsmith_run_id: str | None = Field(default=None, sa_column=Column(String(128), nullable=True))
    langsmith_run_url: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    execution_plan: dict | None = Field(default=None, sa_column=Column(JSONB, nullable=True))
    started_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )
    finished_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True), nullable=True))
    cost_usd: Decimal | None = Field(default=None, sa_column=Column(Numeric(12, 6), nullable=True))
    quality_score: Decimal | None = Field(default=None, sa_column=Column(Numeric(4, 2), nullable=True))
    judge_score: Decimal | None = Field(default=None, sa_column=Column(Numeric(5, 4), nullable=True))
    judge_feedback: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    judge_payload: dict | None = Field(default=None, sa_column=Column(JSONB, nullable=True))
    status: str = Field(default="running", sa_column=Column(String(32), server_default="running"))
    node_timeline: list[dict[str, Any]] | None = Field(default=None, sa_column=Column(JSONB, nullable=True))


class AgentStep(SQLModel, table=True):
    __tablename__ = "agent_steps"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    run_id: uuid.UUID = Field(foreign_key="agent_runs.id")
    agent_name: str = Field(sa_column=Column(String(64), nullable=False))
    model: str = Field(sa_column=Column(String(128), nullable=False))
    input_tokens: int = Field(default=0, sa_column=Column(Integer, server_default="0"))
    output_tokens: int = Field(default=0, sa_column=Column(Integer, server_default="0"))
    latency_ms: int = Field(default=0, sa_column=Column(Integer, server_default="0"))
    started_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )


class ChatMessage(SQLModel, table=True):
    __tablename__ = "chat_messages"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    thread_id: uuid.UUID = Field(foreign_key="chat_threads.id")
    user_id: uuid.UUID = Field(foreign_key="users.id")
    role: str = Field(sa_column=Column(String(16), nullable=False))
    content: str = Field(sa_column=Column(Text, nullable=False))
    agent_run_id: uuid.UUID | None = Field(default=None, foreign_key="agent_runs.id", nullable=True)
    channel: str = Field(default="web", sa_column=Column(String(32), server_default="web"))
    created_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )


class EmbeddingRow(SQLModel, table=True):
    __tablename__ = "embeddings"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    source_type: str = Field(sa_column=Column(String(32), nullable=False))
    source_id: uuid.UUID = Field(sa_column=Column(UUID(as_uuid=True), nullable=False))
    content: str = Field(sa_column=Column(Text, nullable=False))
    embedding: Any = Field(sa_column=Column(Vector(1536), nullable=False))
    created_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )


class ResearchKb(SQLModel, table=True):
    __tablename__ = "research_kb"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID | None = Field(
        default=None,
        sa_column=Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True),
    )
    topic: str = Field(sa_column=Column(String(255), nullable=False))
    content: str = Field(sa_column=Column(Text, nullable=False))
    embedding: Any = Field(sa_column=Column(Vector(1536), nullable=False))
    source_url: str = Field(sa_column=Column(String(1024), nullable=False))
    citation_title: str = Field(sa_column=Column(String(512), nullable=False))


class DailyBrief(SQLModel, table=True):
    __tablename__ = "daily_briefs"
    __table_args__ = (UniqueConstraint("user_id", "day", name="uq_daily_brief_user_day"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    day: date = Field(sa_column=Column(Date, nullable=False))
    body: str = Field(sa_column=Column(Text, nullable=False))
    correlation_id: str = Field(sa_column=Column(String(64), nullable=False))
    created_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )


class TelegramLink(SQLModel, table=True):
    __tablename__ = "telegram_links"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    token: str = Field(sa_column=Column(String(64), unique=True, index=True, nullable=False))
    expires_at: datetime = Field(sa_column=Column(DateTime(timezone=True), nullable=False))
    created_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    )
