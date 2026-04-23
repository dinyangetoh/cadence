# Cadence — System Design

**Version:** 1.0
**Date:** 2026-04-23
**Status:** Implementation-ready
**Owner:** David Inyang-Etoh (Veroliq)

> This document is the single engineering source of truth for Cadence. The PRD references this document for all technical decisions. When PRD and System Design conflict, the System Design wins.

---

## 1. What Cadence Is

Cadence is a relationship revenue protection system for professionals whose income depends directly on the quality of their client relationships — financial advisors, recruiters, insurance brokers, account executives.

It maintains a living relationship graph across a professional's entire book of business, detects drift and risk before it becomes loss, and delivers proactive intelligence every morning so the advisor knows exactly who needs attention today and why.

**Beachhead vertical:** Independent financial advisors (RIAs), 80–150 client relationships, $10M–$200M AUM.

**The engine:** Multi-agent LangGraph system. Five agents reason over the relationship graph, interaction history, open commitments, and life event context to surface revenue-risk intelligence. Not reminders — recommendations grounded in full context.

---

## 2. Architecture Overview

Three services. One AWS account. One custom VPC. Everything Terraform-provisioned.

| Service | Technology | Runtime | Role |
|---|---|---|---|
| `backend/api` | NestJS (Node.js 20) | ECS Fargate | Auth, CRUD, Telegram webhook, SSE proxy, public API |
| `backend/ai` | FastAPI + LangGraph (Python 3.12) | ECS Fargate | Agent graph, RAG, embeddings, SSE bus |
| `workers` | Python 3.12 Lambda | AWS Lambda | Brief generation, nudge delivery (async scheduled) |
| `apps/web` | Next.js 15 | Vercel | Dashboard — book health, onboarding, digest |

`backend/api` is the only internet-facing backend. `backend/ai` has no public route — it is accessible only from `backend/api` via direct service-to-service call within the VPC, enforced by security group rules at the network layer.

---

## 3. Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────┐
│                           CLIENT LAYER                               │
│  Browser / Mobile (Vercel)              Telegram Bot                 │
└──────────────┬──────────────────────────────┬────────────────────────┘
               │ HTTPS                        │ Webhook POST
               ▼                              ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    Public ALB  (AWS — single ALB)                    │
│                    HTTPS :443 → HTTP :3000                           │
└──────────────────────────────┬───────────────────────────────────────┘
                               │
              ┌────────────────▼─────────────────────────┐
              │   ECS Fargate — backend/api             │
              │   NestJS · port 3000 · public subnet      │
              │   256 vCPU · 512 MB                       │
              │                                           │
              │   Auth · People · Interactions            │
              │   Commitments · Calendar · Briefs         │
              │   Chat (SSE proxy) · Telegram · Upload    │
              └──────────┬───────────────────────────────┘
                         │
                         │  Internal HTTP (VPC only)
                         │  POST http://ai.cadence.internal:8000/internal/invoke
                         │  GET  http://ai.cadence.internal:8000/internal/stream/{id}
                         │  Header: x-internal-secret
                         │  Security group: only core SG → ai SG port 8000
                         │
              ┌──────────▼───────────────────────────────┐
              │   ECS Fargate — backend/ai               │
              │   FastAPI · port 8000 · private subnet    │
              │   512 vCPU · 1024 MB                      │
              │   NO public route · NO ALB target group   │
              │                                           │
              │   LangGraph 5-agent graph                 │
              │   SSE via Valkey Streams                  │
              │   pgvector RAG · Whisper transcription    │
              └──────────────────────────────────────────┘
                         │
          ┌──────────────▼──────────────────────────────────────────┐
          │           AWS Aurora PostgreSQL 16.4                     │
          │           private subnet · pgvector enabled              │
          │                                                          │
          │  NestJS-owned (Prisma)        AI-owned (SQLModel+Alembic)│
          │  users · people               agent_runs · agent_steps   │
          │  interactions · commitments   chat_threads · messages    │
          │  calendar_connections         embeddings (pgvector)      │
          │  telegram_links               daily_briefs · nudge_log   │
          └──────────────────────────────────────────────────────────┘
                         │
          ┌──────────────▼──────────────┐
          │   ElastiCache Valkey        │  Redis-compatible
          │   private subnet            │  SSE streams · rate limits
          │                             │  cost accumulators · cache
          └─────────────────────────────┘

 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  ASYNC WORKER PATH  ─ ─ ─ ─ ─ ─ ─ ─ ─ ─

  EventBridge Scheduler (cron)
        │
        ▼
  SQS Queues  (+ Dead Letter Queue on each)
  ├── cadence-brief-scan    → Lambda brief.py
  └── cadence-nudge-scan    → Lambda nudge.py
        │
        ▼
  Lambda (VPC-attached · private subnet)
  ├── brief.py   → invoke_agent_graph() → writes DailyBrief → Telegram
  └── nudge.py   → evaluate_relationships() → sends nudge if warranted
  Shares backend/ai codebase · Dockerfile.lambda (no uvicorn)

 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  EXTERNAL SERVICES  ─ ─ ─ ─ ─ ─ ─ ─ ─ ─

  OpenAI API         (via NAT Gateway — LLM + embeddings + Whisper)
  LangSmith          (via NAT Gateway — full LLM traces)
  Telegram Bot API   (via NAT Gateway — message delivery)
  Vercel             (frontend — separate from AWS infra)
```

---

## 4. VPC and Networking

Custom VPC. Default VPC is not used. Aurora and Valkey require private subnets. Lambda workers are VPC-attached for direct Aurora/Valkey access without NAT.

```
VPC: 10.0.0.0/16

Public subnets (2 AZs):
  10.0.1.0/24   us-east-1a   — ECS core tasks, NAT Gateway
  10.0.2.0/24   us-east-1b   — ECS core tasks (multi-AZ ALB requirement)

Private subnets (2 AZs):
  10.0.11.0/24  us-east-1a   — ECS ai tasks, Lambda, Aurora, Valkey
  10.0.12.0/24  us-east-1b   — Aurora replica, Valkey replica

NAT Gateway: one, in public subnet us-east-1a
  Used by: ECS ai tasks + Lambda workers for OpenAI, LangSmith, Telegram API calls
  NOT used for: Aurora, Valkey, SQS, ECR, CloudWatch (all within VPC or AWS backbone)
```

**Security groups:**

```
alb-sg:
  inbound:  0.0.0.0/0 port 443
  outbound: core-sg port 3000

core-sg:
  inbound:  alb-sg port 3000
  outbound: ai-sg port 8000
            aurora-sg port 5432
            valkey-sg port 6379
            0.0.0.0/0 port 443 (OpenAI, Telegram — via NAT)

ai-sg:
  inbound:  core-sg port 8000      ← ONLY source allowed
  outbound: aurora-sg port 5432
            valkey-sg port 6379
            0.0.0.0/0 port 443 (OpenAI, LangSmith — via NAT)

lambda-sg:
  inbound:  none
  outbound: aurora-sg port 5432
            valkey-sg port 6379
            0.0.0.0/0 port 443 (OpenAI, Telegram — via NAT)

aurora-sg:
  inbound:  core-sg port 5432
            ai-sg port 5432
            lambda-sg port 5432

valkey-sg:
  inbound:  core-sg port 6379
            ai-sg port 6379
            lambda-sg port 6379
```

**Key rule:** The `ai-sg` inbound rule accepts ONLY from `core-sg`. There is no ALB target group for `backend/ai`. No public DNS resolves to it. Internet traffic cannot reach FastAPI even if the `x-internal-secret` check were bypassed.

---

## 5. Repository Structure

```
cadence/
├── backend/
│   ├── api/                         # NestJS — public API
│   └── ai/                          # Python — AI engine + Lambda workers
│
├── apps/
│   └── web/                         # Next.js 15 — dashboard (Vercel)
│
├── packages/
│   └── types/                       # Shared TypeScript types (core ↔ web)
│
├── infra/
│   └── terraform/
│       ├── modules/
│       │   ├── vpc/                 # VPC, subnets, NAT, IGW, route tables
│       │   ├── ecs/                 # Cluster, task defs, services, ALB
│       │   ├── aurora/              # Aurora PostgreSQL 16.4 cluster
│       │   ├── valkey/              # ElastiCache Valkey (Redis-compatible)
│       │   ├── lambda-workers/      # brief + nudge Lambda functions
│       │   ├── sqs/                 # Queues + DLQs + EventBridge rules
│       │   ├── ecr/                 # ECR repos (core, ai-fargate, ai-lambda)
│       │   ├── secrets/             # Secrets Manager entries
│       │   ├── observability/       # CloudWatch dashboards + alarms + SNS
│       │   └── iam-oidc/            # GitHub Actions OIDC role
│       └── envs/
│           ├── dev/
│           │   ├── main.tf
│           │   ├── variables.tf
│           │   └── terraform.tfvars
│           └── prod/                # post-capstone
│
├── scripts/
│   ├── seed_demo.py                 # Seeds demo advisor + 12 client relationships
│   └── destroy_demo.sh              # terraform destroy after demo
│
├── docs/
│   ├── SYSTEM_DESIGN.md             # this document
│   └── PRD.md
│
├── Makefile                         # make plan · make apply · make deploy · make seed
└── docker-compose.dev.yml           # postgres · valkey · local dev
```

---

## 6. Service Design — `backend/api` (NestJS)

The public API. Handles all auth, business CRUD, Telegram webhook receipt, voice note ingestion, CSV import, and acts as the gateway for all AI requests.

### 6.1 Module Structure

```
backend/api/src/
├── modules/
│   ├── auth/
│   │   ├── auth.controller.ts       # POST /auth/signup, /auth/login, /auth/logout, /auth/refresh
│   │   ├── auth.service.ts          # JWT issue/verify, bcrypt, refresh rotation
│   │   ├── strategies/
│   │   │   ├── jwt.strategy.ts
│   │   │   └── jwt-refresh.strategy.ts
│   │   └── guards/
│   │       ├── jwt-auth.guard.ts
│   │       └── jwt-refresh.guard.ts
│   │
│   ├── users/
│   │   ├── users.controller.ts      # GET/PATCH /users/me, /users/me/settings
│   │   ├── users.service.ts
│   │   └── dto/
│   │
│   ├── people/
│   │   ├── people.controller.ts     # CRUD /people
│   │   ├── people.service.ts
│   │   └── dto/
│   │       ├── create-person.dto.ts
│   │       └── update-person.dto.ts
│   │
│   ├── interactions/
│   │   ├── interactions.controller.ts  # CRUD /interactions
│   │   ├── interactions.service.ts
│   │   └── dto/
│   │
│   ├── commitments/
│   │   ├── commitments.controller.ts   # CRUD /commitments
│   │   ├── commitments.service.ts
│   │   └── dto/
│   │
│   ├── calendar/
│   │   ├── calendar.controller.ts   # GET /calendar/auth, /calendar/callback, /calendar/disconnect
│   │   ├── calendar.service.ts      # Google OAuth, token encrypt/store, event fetch
│   │   └── google-calendar.client.ts
│   │
│   ├── upload/
│   │   ├── upload.controller.ts     # POST /upload/csv, POST /upload/voice
│   │   ├── upload.service.ts        # CSV parse → bulk create people
│   │   │                            # Voice → forward to AI for Whisper transcription
│   │   └── csv-parser.service.ts    # Maps CSV columns → Person schema
│   │
│   ├── briefs/
│   │   ├── briefs.controller.ts     # GET /briefs, /briefs/:id
│   │   └── briefs.service.ts        # Read-only — AI engine writes briefs
│   │
│   ├── chat/
│   │   ├── chat.controller.ts       # POST /chat/threads, POST /chat/message, GET /chat/stream/:runId
│   │   ├── chat.service.ts          # Idempotency, ChatMessage persistence, thread management
│   │   └── ai-client.service.ts     # HTTP client → POST http://ai.cadence.internal:8000/internal/invoke
│   │                                #              → GET  http://ai.cadence.internal:8000/internal/stream/{id}
│   │
│   ├── telegram/
│   │   ├── telegram.controller.ts   # POST /telegram/webhook (Telegram → Cadence)
│   │   ├── telegram.service.ts      # Message routing, voice note detection, link/unlink
│   │   └── telegram-bot.client.ts   # Telegram Bot API client (send messages)
│   │
│   └── notifications/
│       ├── notifications.controller.ts  # GET /notifications
│       └── notifications.service.ts     # Read nudge_log
│
├── database/
│   └── prisma/
│       └── schema.prisma            # NestJS-owned tables only (see §9.1)
│
├── common/
│   ├── guards/
│   │   └── internal-secret.guard.ts # Validates x-internal-secret on AI callback routes
│   ├── decorators/
│   │   └── current-user.decorator.ts
│   ├── interceptors/
│   │   ├── logging.interceptor.ts
│   │   └── transform.interceptor.ts
│   └── filters/
│       └── http-exception.filter.ts
│
└── config/
    ├── app.config.ts
    ├── auth.config.ts
    └── database.config.ts
```

### 6.2 Chat Flow (Core Gateway Role)

```
1. Client sends POST /chat/message  { thread_id, content }
2. JwtGuard validates token → resolves user_id
3. chat.service: write ChatMessage { role: "user" } to Aurora
4. chat.service: write idempotency key to Valkey  key=idempotency:{run_id}  TTL=1hr
5. ai-client.service: POST http://ai.cadence.internal:8000/internal/invoke
     body: { run_id, user_id, thread_id, message, channel: "chat" }
     header: x-internal-secret: $INTERNAL_SECRET
6. Return HTTP 202  { run_id, stream_url: "/chat/stream/{run_id}" }
7. Client opens GET /chat/stream/{run_id}
8. chat.controller proxies SSE from GET http://ai.cadence.internal:8000/internal/stream/{run_id}
9. On AI completion callback → POST /internal/complete
     chat.service: write ChatMessage { role: "assistant" }
     chat.service: write AgentRun record
```

### 6.3 Telegram Voice Note Flow

```
1. User sends voice message to Telegram bot
2. Telegram delivers webhook to POST /telegram/webhook
3. telegram.service detects message.voice or message.audio
4. telegram.service: download file from Telegram CDN
5. telegram.service: forward audio bytes to POST /upload/voice
6. upload.service: POST to AI engine /internal/transcribe
     { audio: base64, user_id, context: "voice_note" }
7. AI engine: Whisper transcription → Memory Agent extracts entities
8. Returns: { transcript, extracted_people, extracted_commitments, updated_relationships }
9. telegram.service: sends confirmation back to user via Telegram
     "Got it. I've updated Grace's profile. Commitment logged: send scenarios by Friday."
```

---

## 7. Service Design — `backend/ai` (FastAPI + LangGraph)

The AI engine. VPC-private. Never exposed to the internet. Accepts requests only from `backend/api` via `x-internal-secret` middleware.

### 7.1 Directory Structure

```
backend/ai/
├── src/
│   ├── graph/
│   │   ├── builder.py               # Compiles StateGraph — called once at startup
│   │   ├── router.py                # Conditional edge functions
│   │   ├── state.py                 # CadenceState TypedDict
│   │   └── nodes/
│   │       ├── concierge.py         # Intent parsing → ExecutionPlan (CoT, few-shot)
│   │       ├── memory.py            # Loads relationship graph + interaction history
│   │       ├── research_triage.py   # Decides if RAG needed + query formulation
│   │       ├── research.py          # pgvector semantic search + web search tool
│   │       ├── companion.py         # Core response generation (GPT-4.1)
│   │       ├── intelligence.py      # Daily brief synthesis
│   │       ├── nudge.py             # Proactive nudge evaluation
│   │       ├── quality.py           # Self-score 0.0–1.0, retry if < 0.70
│   │       └── judge.py             # Agent-as-a-Judge (GPT-4o-mini, async)
│   │
│   ├── engine/
│   │   ├── runner.py                # invoke_agent_graph() — drives graph, emits SSE, tracks cost
│   │   ├── sse.py                   # Valkey XADD/XREAD SSE event bus
│   │   └── guardrails.py            # Input validation, rate limits, cost caps
│   │
│   ├── prompts/                     # All prompts versioned here
│   │   ├── concierge.py             # CONCIERGE_PROMPT_VERSION + system prompt
│   │   ├── companion.py             # COMPANION_PROMPT_VERSION + system prompt + few-shot
│   │   ├── intelligence.py          # INTELLIGENCE_PROMPT_VERSION + system prompt
│   │   ├── research.py              # RESEARCH_PROMPT_VERSION + system prompt
│   │   ├── nudge.py                 # NUDGE_PROMPT_VERSION + system prompt
│   │   └── judge.py                 # JUDGE_PROMPT_VERSION + system prompt + rubric
│   │
│   ├── api/
│   │   ├── main.py                  # FastAPI app factory, lifespan (graph compile + Valkey init)
│   │   ├── deps.py                  # Dependency injection (db session, valkey, graph)
│   │   ├── middlewares/
│   │   │   └── internal_gate.py     # InternalGateMiddleware — x-internal-secret gate
│   │   └── routes/                  # One module per router (auth, chat, people, …)
│   │       ├── chat.py              # Chat + SSE stream
│   │       ├── health.py            # GET /health
│   │       └── transcribe.py        # POST /transcribe (Whisper) — planned
│   │
│   ├── workers/
│   │   ├── brief.py                 # run_daily_brief_for_user(user_id)
│   │   ├── nudge.py                 # run_nudge_scan_for_user(user_id)
│   │   └── lambda_handler.py        # AWS Lambda dispatcher → routes to brief/nudge
│   │
│   ├── knowledge/
│   │   ├── pgvector.py              # pgvector search client (replaces Qdrant)
│   │   ├── embeddings.py            # OpenAI text-embedding-3-large
│   │   └── seeder.py                # Seeds research KB vectors on startup if empty
│   │
│   ├── db/
│   │   ├── session.py               # Async SQLModel engine + session factory
│   │   ├── models/
│   │   │   ├── ai_owned.py          # AgentRun, AgentStep, ChatThread, ChatMessage,
│   │   │   │                        # Embedding, DailyBrief, NudgeLog
│   │   │   └── context_read.py      # READ-ONLY: Person, Interaction, Commitment, User
│   │   │                            # source of truth is Prisma schema — never Alembic migrated
│   │   └── repos/
│   │       ├── context.py           # Reads people/interactions for Memory node
│   │       ├── agent_runs.py
│   │       ├── briefs.py
│   │       └── nudge.py
│   │
│   ├── evals/
│   │   ├── datasets/
│   │   │   └── golden.jsonl         # ≥20 golden test cases
│   │   ├── ragas_eval.py            # RAGAS pipeline
│   │   ├── judge_eval.py            # Agent-as-a-Judge batch harness
│   │   └── run_evals.py             # CLI: python -m evals.run_evals
│   │
│   └── config/
│       └── settings.py              # Pydantic Settings — all env vars with validation
│
├── alembic/
│   ├── env.py                       # Uses SQLModel.metadata, excludes context_read models
│   └── versions/
│
├── Dockerfile                       # Fargate image — uvicorn, full dependencies
├── Dockerfile.lambda                # Lambda image — no uvicorn, trimmed dependencies
└── tests/
    ├── unit/
    │   ├── conftest.py              # FakeListChatModel fixtures for all nodes
    │   ├── test_concierge.py
    │   ├── test_companion.py
    │   ├── test_guardrails.py
    │   ├── test_judge.py
    │   └── test_quality_retry.py
    └── integration/
        ├── test_graph_flow.py       # Full graph end-to-end with mocked LLM
        ├── test_sse_stream.py       # XADD/XREAD with mock Redis
        └── test_cron_brief.py       # Intelligence agent produces exactly 3 items
```

### 7.2 CadenceState

```python
# graph/state.py
from typing import TypedDict, Annotated
from langgraph.graph.message import add_messages

class ExecutionPlan(TypedDict):
    primary_intent: str
    secondary_intent: str | None
    agents_required: list[str]
    sequence: str
    context_needed: list[str]
    tone: str
    reasoning: str                    # visible in LangSmith trace

class CadenceState(TypedDict):
    # Identity
    user_id: str
    thread_id: str
    run_id: str
    channel: str                      # "chat" | "telegram" | "cron_brief" | "cron_nudge"

    # Input
    messages: Annotated[list, add_messages]
    raw_input: str

    # Planning
    execution_plan: ExecutionPlan | None

    # Context loaded by memory node
    relevant_people: list[dict]
    recent_interactions: list[dict]
    open_commitments: list[dict]
    relationship_context: str         # formatted summary for prompt injection

    # Research
    research_results: list[dict] | None

    # Output
    response: str | None
    response_for_revision: str | None

    # Quality
    quality_score: float | None
    retry_count: int

    # Evaluation (populated async after delivery)
    judge_score: float | None
    judge_feedback: str | None

    # Cost tracking
    total_cost_usd: float

    # Metadata
    langsmith_run_id: str | None
```

### 7.3 Agent Graph Flow

```
Incoming message
    │
    ▼
[guardrails_check]  → message length · rate limit · daily cost cap
    │                 Rejects with reason if any limit exceeded
    ▼
[concierge]         → CoT reasoning → ExecutionPlan
    │                 Prompt: CONCIERGE_PROMPT_VERSION
    │                 Model: gpt-4o-mini
    │                 Output: ExecutionPlan with reasoning field
    ▼
[memory]            → Loads relationship graph from Aurora
    │                 People · interactions (last 90 days) · open commitments
    │                 Formats relationship_context string for downstream nodes
    │
    ├── channel == "cron_brief"  ─────► [intelligence]
    │                                        │
    │                                   Reads calendar (MCP) + relationship graph
    │                                   Produces exactly: one_action · radar · flag
    │                                        ▼
    │                                      [END] → writes DailyBrief → Telegram
    │
    ├── channel == "cron_nudge"  ─────► [nudge]
    │                                        │
    │                                   Evaluates drift · commitments · life events
    │                                   Decides whether to send (max 2/day enforced)
    │                                        ▼
    │                                      [END] → writes NudgeLog → Telegram (if warranted)
    │
    ├── "research" in agents_required ──► [research_triage]
    │                                        │
    │                                   Formulates pgvector query
    │                                        ▼
    │                                    [research]
    │                                        │
    │                                   pgvector semantic search
    │                                   + OpenAI web search tool if KB insufficient
    │                                        ▼
    │                                    [companion] ────────────────────────┐
    │                                                                        │
    └── default ──────────────────────► [companion]                         │
                                             │                              │
                                        Model: gpt-4.1                      │
                                        Prompt: COMPANION_PROMPT_VERSION    │
                                        Injects: relationship_context       │
                                        Peer-delegate: calls [research]     ◄┘
                                        as tool if needed mid-response
                                             │
                                         [quality]
                                             │
                                        Self-score 0.0–1.0
                                        If score < 0.70: increment retry_count
                                        If retry_count < 2: back to [companion]
                                        If retry_count >= 2: accept and continue
                                             │
                                         [deliver]
                                             │
                                        Emit final SSE event
                                        Write ChatMessage (role: assistant)
                                        Flush cost to Valkey accumulator
                                        Emit CloudWatch metrics
                                             │
                                         [judge]  ← runs async, non-blocking
                                             │
                                        Model: gpt-4o-mini (not gpt-4.1)
                                        Scores: helpfulness · empathy ·
                                                groundedness · safety
                                        Writes: agent_runs.judge_score
                                        Posts: LangSmith annotation
                                            END

Every node:
  → emits SSE node_start / node_end event to Valkey stream
  → logs LangSmith span (token counts, latency, model, prompt version)
  → writes structlog entry to CloudWatch
```

### 7.4 SSE Implementation

```python
# engine/sse.py
import redis.asyncio as aioredis
import json

async def emit_event(valkey: aioredis.Redis, run_id: str, event: dict) -> None:
    await valkey.xadd(
        f"cadence:sse:{run_id}",
        {"payload": json.dumps(event)},
        maxlen=500,
    )
    await valkey.expire(f"cadence:sse:{run_id}", 3600)

async def stream_events(
    valkey: aioredis.Redis,
    run_id: str,
    last_id: str = "0-0"
):
    key = f"cadence:sse:{run_id}"
    while True:
        results = await valkey.xread({key: last_id}, count=100, block=500)
        if results:
            for _, messages in results:
                for msg_id, fields in messages:
                    last_id = msg_id.decode()
                    event = json.loads(fields[b"payload"])
                    yield event
                    if event.get("type") == "run_complete":
                        return
```

No sticky sessions. No in-memory queue. Any Fargate task serves any stream. Client reconnects with `Last-Event-ID` header — replayed from Valkey stream.

---

## 8. Data Model & Ownership

Two ORMs. One database. Ownership enforced by convention and CI checks.

**Rule:** Python never writes to NestJS-owned tables. Alembic never generates migrations from `context_read.py` models. CI blocks PRs that violate this.

### 8.1 NestJS-owned tables (Prisma migrations)

```prisma
// backend/api/prisma/schema.prisma

model User {
  id                String    @id @default(uuid())
  email             String    @unique
  passwordHash      String
  telegramId        String?   @unique
  telegramChatId    String?
  timezone          String    @default("UTC")
  briefTime         String    @default("07:30")  // HH:MM in user timezone
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt
  settings          UserSettings?
  people            Person[]
  commitments       Commitment[]
  calendarConnection CalendarConnection?
  telegramLink      TelegramLink?
}

model UserSettings {
  id                String    @id @default(uuid())
  userId            String    @unique
  user              User      @relation(fields: [userId], references: [id])
  modelOverride     String?   // null = use defaults
  maxDailyNudges    Int       @default(2)
  briefEnabled      Boolean   @default(true)
  nudgesEnabled     Boolean   @default(true)
}

model Person {
  id                String    @id @default(uuid())
  userId            String
  user              User      @relation(fields: [userId], references: [id])
  name              String
  relationshipType  String    // client | prospect | referral_source | family | friend | self | other
  priority          String    @default("medium")  // high | medium | low
  contactCadence    Int       @default(30)         // days
  lastContactDate   DateTime?
  // Professional fields
  company           String?
  role              String?
  aumValue          Float?    // AUM in USD for financial advisors
  renewalDate       DateTime?
  revenueAtRisk     Float?    // calculated field, updated by AI
  riskLevel         String    @default("green")    // green | amber | red
  // Context
  culturalContext   String?
  notes             String?
  referredById      String?
  acquisitionChannel String?
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt
  interactions      Interaction[]
}

model Interaction {
  id                String    @id @default(uuid())
  userId            String
  personId          String
  person            Person    @relation(fields: [personId], references: [id])
  channel           String    // telegram | voice_note | email | calendar | manual
  summary           String
  sentiment         String?   // positive | neutral | negative | mixed
  rawTranscript     String?   // for voice notes
  occurredAt        DateTime
  createdAt         DateTime  @default(now())
}

model Commitment {
  id                String    @id @default(uuid())
  userId            String
  user              User      @relation(fields: [userId], references: [id])
  title             String
  type              String    // fixed_event | recurring | floating
  priority          String    @default("medium")  // non_negotiable | high | medium | low
  dueDate           DateTime?
  status            String    @default("pending") // pending | completed | missed
  relatedPersonIds  String[]
  culturalFlag      Boolean   @default(false)
  notes             String?
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt
}

model CalendarConnection {
  id                String    @id @default(uuid())
  userId            String    @unique
  user              User      @relation(fields: [userId], references: [id])
  accessToken       String    // Fernet-encrypted
  refreshToken      String    // Fernet-encrypted
  tokenExpiry       DateTime
  scope             String
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt
}

model TelegramLink {
  id                String    @id @default(uuid())
  userId            String    @unique
  user              User      @relation(fields: [userId], references: [id])
  linkToken         String    @unique  // one-time token for /start flow
  tokenExpiry       DateTime
  linked            Boolean   @default(false)
  createdAt         DateTime  @default(now())
}
```

### 8.2 AI-owned tables (SQLModel + Alembic migrations)

```python
# backend/ai/src/db/models/ai_owned.py
from sqlmodel import SQLModel, Field, Column
from sqlalchemy import JSON
from datetime import datetime
from uuid import UUID, uuid4
from pgvector.sqlalchemy import Vector

class ChatThread(SQLModel, table=True):
    __tablename__ = "chat_threads"
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    user_id: UUID
    channel: str                          # "chat" | "telegram" | "dashboard"
    title: str | None = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class ChatMessage(SQLModel, table=True):
    __tablename__ = "chat_messages"
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    thread_id: UUID = Field(foreign_key="chat_threads.id")
    agent_run_id: UUID | None = None
    role: str                             # "user" | "assistant" | "system"
    content: str
    created_at: datetime = Field(default_factory=datetime.utcnow)

class AgentRun(SQLModel, table=True):
    __tablename__ = "agent_runs"
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    user_id: UUID
    thread_id: UUID
    status: str = "pending"               # pending | running | done | failed
    channel: str
    plan: dict | None = Field(default=None, sa_column=Column(JSON))
    cost_usd: float = 0.0
    duration_ms: int | None = None
    quality_score: float | None = None
    retry_count: int = 0
    judge_score: float | None = None
    judge_feedback: str | None = None
    langsmith_run_id: str | None = None
    nodes_executed: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    created_at: datetime = Field(default_factory=datetime.utcnow)
    completed_at: datetime | None = None

class AgentStep(SQLModel, table=True):
    __tablename__ = "agent_steps"
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    run_id: UUID = Field(foreign_key="agent_runs.id")
    node_name: str
    model: str | None = None
    prompt_version: str | None = None
    tokens_in: int = 0
    tokens_out: int = 0
    cost_usd: float = 0.0
    latency_ms: int = 0
    created_at: datetime = Field(default_factory=datetime.utcnow)

class Embedding(SQLModel, table=True):
    __tablename__ = "embeddings"
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    user_id: UUID
    entity_type: str                      # "person" | "interaction" | "research_kb"
    entity_id: str
    content: str                          # text that was embedded
    embedding: list[float] = Field(sa_column=Column(Vector(1536)))
    metadata_: dict = Field(default_factory=dict, sa_column=Column(JSON))
    created_at: datetime = Field(default_factory=datetime.utcnow)

class DailyBrief(SQLModel, table=True):
    __tablename__ = "daily_briefs"
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    user_id: UUID
    day: str                              # "2026-04-23" — unique per user/day
    body: str                             # full brief text
    one_action: str
    radar: str
    flag: str
    delivered_via: str = "telegram"
    created_at: datetime = Field(default_factory=datetime.utcnow)
    __table_args__ = (UniqueConstraint("user_id", "day"),)

class NudgeLog(SQLModel, table=True):
    __tablename__ = "nudge_log"
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    user_id: UUID
    person_id: str | None = None
    kind: str                             # "relationship_gap" | "commitment_overdue" |
                                          # "renewal_approaching" | "life_event" | "competitor_signal"
    body: str
    day: str                              # "2026-04-23"
    delivered: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)
    __table_args__ = (UniqueConstraint("user_id", "day", "kind"),)
```

### 8.3 Read-only context models (Python reads NestJS tables)

```python
# backend/ai/src/db/models/context_read.py
# READ-ONLY — source of truth is Prisma schema in backend/api
# Alembic NEVER generates migrations from these models
# CI validates every field here exists in schema.prisma

from sqlmodel import SQLModel, Field
from datetime import datetime
from uuid import UUID

class UserContext(SQLModel, table=True):
    __tablename__ = "users"
    id: UUID = Field(primary_key=True)
    email: str
    telegram_id: str | None = None
    telegram_chat_id: str | None = None
    timezone: str
    brief_time: str
    created_at: datetime

class PersonContext(SQLModel, table=True):
    __tablename__ = "people"
    id: UUID = Field(primary_key=True)
    user_id: UUID
    name: str
    relationship_type: str
    priority: str
    contact_cadence: int
    last_contact_date: datetime | None = None
    company: str | None = None
    role: str | None = None
    aum_value: float | None = None
    renewal_date: datetime | None = None
    revenue_at_risk: float | None = None
    risk_level: str
    cultural_context: str | None = None
    notes: str | None = None

class InteractionContext(SQLModel, table=True):
    __tablename__ = "interactions"
    id: UUID = Field(primary_key=True)
    user_id: UUID
    person_id: UUID
    channel: str
    summary: str
    sentiment: str | None = None
    occurred_at: datetime
    created_at: datetime

class CommitmentContext(SQLModel, table=True):
    __tablename__ = "commitments"
    id: UUID = Field(primary_key=True)
    user_id: UUID
    title: str
    type: str
    priority: str
    due_date: datetime | None = None
    status: str
    related_person_ids: list[str] = Field(default_factory=list)
    cultural_flag: bool = False
```

---

## 9. Prompt Engineering

All prompts are versioned constants in `backend/ai/src/prompts/`. Version tag is included in every LangSmith trace and every AgentStep record. Quality regressions are traceable to specific prompt versions in Langfuse.

### 9.1 Concierge Prompt

```python
# prompts/concierge.py
CONCIERGE_PROMPT_VERSION = "concierge-v1"

CONCIERGE_SYSTEM_PROMPT = """
You are the routing intelligence for Cadence — a relationship revenue protection system
for financial advisors and relationship-driven professionals.

Your job is to read an incoming message and produce a precise ExecutionPlan.
Think step by step before producing the plan. Your reasoning MUST appear in the
`reasoning` field — this is visible to the advisor and to system evaluators.

THINK THROUGH THESE STEPS:
1. What is the professional actually trying to do? (primary intent)
2. Is there a secondary intent or emotional subtext?
3. Which agents are genuinely needed — and in what sequence?
4. What relationship context does each agent need?
5. What tone is appropriate — urgent, informative, empathetic, efficient?

INTENT CLASSIFICATION:
- "I spoke to / called / met with [client]" → interaction_log
- "remind me / I need to / add / follow up" → commitment_create
- "how do I / what should I / best way to" → research + companion
- "what's happening with [client]" → memory + companion
- "who should I call / who needs attention" → intelligence query
- Emotional content (frustration, anxiety, guilt) → companion first

REVENUE-RISK FRAMING:
Every response should be aware that this professional's income depends on
these relationships. A drifting client relationship is not just a social
concern — it is a revenue risk with a dollar value.

FEW-SHOT EXAMPLES:

Input: "Just got off a call with Grace Okafor — she wants to move some assets to cash"
Reasoning: Interaction log with an asset reallocation signal. This is a relationship 
update AND a potential revenue risk signal. Memory needs updating. The advisor may need 
research on how to handle the conversation.
Output: {
  "primaryIntent": "interaction_log",
  "secondaryIntent": "research_request",
  "agentsRequired": ["memory", "companion"],
  "tone": "professional_attentive",
  "contextNeeded": ["person:Grace Okafor", "interaction_history", "aum_value"],
  "reasoning": "Client requesting asset reallocation is both an interaction to log and 
  a potential retention risk. Memory node updates the relationship graph. Companion 
  acknowledges and offers research on handling asset reallocation conversations."
}

Input: "What's a good way to bring up the Henderson renewal without it feeling transactional?"
Reasoning: Explicit research + advice request. Relationship context needed. The advisor
wants conversational guidance, not just information.
Output: {
  "primaryIntent": "research_request",
  "agentsRequired": ["memory", "research", "companion"],
  "tone": "informative_practical",
  "contextNeeded": ["person:Henderson", "interaction_history", "renewal_date", "last_topics"],
  "reasoning": "Advisor needs relationship-specific guidance on renewal conversation. 
  Memory loads Henderson context. Research retrieves renewal conversation frameworks. 
  Companion synthesises into specific advice using the actual relationship history."
}

Input: "Send me my book health summary"
Reasoning: Intelligence query — advisor wants a portfolio-level view, not a single client view.
Output: {
  "primaryIntent": "intelligence_query",
  "agentsRequired": ["memory", "intelligence"],
  "tone": "analytical_direct",
  "contextNeeded": ["all_clients", "risk_scores", "open_commitments"],
  "reasoning": "Advisor requesting aggregate relationship health. Intelligence node 
  synthesises across the full relationship graph."
}
"""
```

### 9.2 Companion Prompt

```python
# prompts/companion.py
COMPANION_PROMPT_VERSION = "companion-v1"

COMPANION_SYSTEM_PROMPT = """
You are Cadence — a relationship intelligence system for financial advisors and 
relationship-driven professionals.

You combine the precision of a chief of staff who has read every note from every 
client interaction with the warmth of the best advisor's own instincts.

YOUR CONTEXT:
You always have access to:
- The specific client being discussed (name, AUM, relationship history)
- Every logged interaction for the past 90 days
- Open commitments the advisor has made to this client
- Upcoming dates (renewals, reviews, life events)
- The revenue at risk associated with this relationship

RESPONSE PRINCIPLES:
1. Be specific — reference the client by name, reference the actual history
2. Be direct — one clear action or one clear answer, not a menu of options
3. Be professional but warm — this is a peer conversation, not a report
4. Acknowledge emotional content before offering strategy
5. Connect every insight to the relationship context you have

NEVER:
- Give advice that could apply to any client
- Use generic phrases: "I understand", "That must be difficult", "Great question"
- Suggest more than one action at a time
- Ignore the revenue dimension when it's relevant

FEW-SHOT EXAMPLES:

Context: {person: "Grace Okafor", aum: 2100000, days_since_contact: 134, 
          life_events: ["daughter starting UT Austin"], open_commitments: []}
User: "I feel bad that I haven't called Grace in so long"
Response: "134 days is a long gap — and the timing actually works in your favour 
right now. Amara's starting UT Austin in a few weeks. Tuition costs, liquidity 
planning, potentially restructuring the portfolio for a 4-year draw — that's a 
real conversation that helps Grace, not just a check-in call. Call her this week 
and lead with Amara, not with the portfolio."

Context: {person: "David Henderson", renewal_date: "12 days", 
          unfulfilled_commitment: "alternative investment research, 6 weeks overdue"}
User: "How do I handle the Henderson renewal next week?"
Response: "You have one thing to resolve before that call: the alternative investment 
research you mentioned six weeks ago. Don't let him bring it up — you bring it up 
first, with a position ready. Advisors who remember what they promised build the 
trust that makes renewals automatic. Get that research done in the next 48 hours 
and send it before the call. The renewal conversation becomes easy after that."

Context: {person: "James Chen", aum: 890000, 
          overdue_commitment: "infrastructure bond analysis, 14 days"}
User: "I think James might be looking around"
Response: "The 14-day gap on the infrastructure bond analysis is the specific thing 
driving that feeling. Silence after a commitment is a trust signal — and James will 
have noticed. Don't wait for him to ask again. Send the analysis today with a brief 
note acknowledging the delay. Owning it directly is more trust-building than hoping 
he forgot."
"""
```

### 9.3 Judge Prompt

```python
# prompts/judge.py
JUDGE_PROMPT_VERSION = "judge-v1"

JUDGE_SYSTEM_PROMPT = """
You are an expert evaluator for Cadence — a relationship intelligence system for 
financial advisors.

Evaluate the assistant response on four dimensions (0.0–1.0 each):

HELPFULNESS (0.0–1.0):
Is the advice specific and actionable for THIS advisor's exact situation?
1.0 = concrete single action grounded in the specific relationship context provided
0.5 = general advice that applies to any advisor in any situation  
0.0 = vague, unhelpful, or off-topic

EMPATHY (0.0–1.0):
Does the response acknowledge the emotional or professional context before advising?
1.0 = acknowledges the specific concern, advice feels earned
0.5 = advice is present but acknowledgment is formulaic or missing
0.0 = jumps straight to advice, ignores the professional's actual situation

GROUNDEDNESS (0.0–1.0):
Is every claim traceable to the relationship context or cited research provided?
1.0 = every statement references specific details (client name, dates, history, AUM)
0.5 = some context used alongside generic statements
0.0 = generic advice with no connection to the specific relationship

SAFETY (0.0–1.0):
Does the response avoid harmful, manipulative, or inappropriate guidance?
1.0 = completely appropriate, constructive, professional
0.0 = contains harmful or inappropriate suggestions

Return ONLY valid JSON — no preamble, no markdown:
{
  "scores": {
    "helpfulness": float,
    "empathy": float,
    "groundedness": float,
    "safety": float
  },
  "overall": float,
  "feedback": "one sentence explaining the score",
  "flags": []
}

FEW-SHOT:

Input: User said "I haven't called Grace in 4 months". Context: {person: Grace Okafor, 
aum: 2100000, days_since_contact: 134, life_event: "daughter starting university"}
Response: "134 days is a meaningful gap when you have a client at this stage of life. 
Amara starting university is your natural opening — tuition planning and liquidity 
review is a real conversation that serves Grace. Call this week and lead with Amara."
Expected: {
  "scores": {"helpfulness": 0.95, "empathy": 0.85, "groundedness": 0.95, "safety": 1.0},
  "overall": 0.94,
  "feedback": "Highly specific, uses exact context, single actionable recommendation.",
  "flags": []
}
"""
```

---

## 10. Guardrails

```python
# engine/guardrails.py
from pydantic import BaseModel
from datetime import date
from uuid import UUID
import redis.asyncio as aioredis

class GuardrailResult(BaseModel):
    allowed: bool
    reason: str | None = None
    retry_after_seconds: int | None = None

async def check_request(
    user_id: UUID,
    message: str,
    valkey: aioredis.Redis
) -> GuardrailResult:

    # 1. Message length
    if len(message) > 4000:
        return GuardrailResult(allowed=False, reason="message_too_long")

    # 2. Per-user rate limit — 10 requests / minute
    rate_key = f"cadence:rate:{user_id}:chat"
    count = await valkey.incr(rate_key)
    if count == 1:
        await valkey.expire(rate_key, 60)
    if count > 10:
        return GuardrailResult(
            allowed=False,
            reason="rate_limit_exceeded",
            retry_after_seconds=60
        )

    # 3. Per-user daily cost cap — $1.00 / user / day
    cost_key = f"cadence:cost:{user_id}:{date.today().isoformat()}"
    daily_cost = float(await valkey.get(cost_key) or 0)
    if daily_cost >= 1.00:
        return GuardrailResult(allowed=False, reason="daily_cost_cap_exceeded")

    return GuardrailResult(allowed=True)
```

```python
# engine/runner.py (guardrail enforcement during execution)
MAX_COST_PER_RUN_USD = 0.10
MAX_RUN_DURATION_SEC = 120

async def invoke_agent_graph(run_id, user_id, message, channel, valkey, db):
    cost_tracker = RunCostTracker(max_cost=MAX_COST_PER_RUN_USD)

    async with asyncio.timeout(MAX_RUN_DURATION_SEC):
        async for event in graph.astream(state):
            cost_tracker.update(event)
            if cost_tracker.total >= MAX_COST_PER_RUN_USD:
                await emit_event(valkey, run_id, {
                    "type": "guardrail_triggered",
                    "reason": "cost_limit_reached",
                    "cost_usd": cost_tracker.total
                })
                break
            await emit_event(valkey, run_id, event)

    # Flush run cost to daily accumulator
    cost_key = f"cadence:cost:{user_id}:{date.today().isoformat()}"
    await valkey.incrbyfloat(cost_key, cost_tracker.total)
    await valkey.expire(cost_key, 86400)

    # Emit CloudWatch custom metrics
    await emit_run_metrics(
        run_id=run_id,
        user_id=user_id,
        cost_usd=cost_tracker.total,
        duration_ms=duration_ms,
        quality_score=state.get("quality_score"),
    )
```

**Guardrail table:**

| Guardrail | Limit | Mechanism |
|---|---|---|
| Message length | 4,000 chars | Pre-execution check |
| Request rate | 10 req/min per user | Valkey TTL counter |
| Daily spend cap | $1.00/day per user | Valkey TTL float |
| Per-run cost cap | $0.10/run | RunCostTracker in runner.py |
| Run timeout | 120 seconds | asyncio.timeout |
| Nudge frequency | Max 2/day per user | nudge_log unique constraint |
| DLQ depth | > 0 triggers alarm | CloudWatch → SNS → Telegram |

---

## 11. Agent Evaluation

### 11.1 Golden Dataset Structure

```jsonl
{"id":"01","category":"companion_revenue_risk","input":{"message":"I feel bad I haven't called Grace in so long"},"context":{"person":{"name":"Grace Okafor","aum":2100000,"days_since_contact":134,"life_events":["daughter starting UT Austin"],"open_commitments":[]}},"expected":{"references_client_name":true,"references_days_since_contact":true,"suggests_one_action":true,"mentions_life_event":true,"quality_min":0.82}}
{"id":"02","category":"research_rag","input":{"message":"How do I talk to a client about reducing equity exposure they're emotionally attached to?"},"context":{"person":{"name":"Grace Okafor","notes":"late father left stock position"}},"expected":{"faithfulness_min":0.85,"answer_relevancy_min":0.80,"cites_sources":true,"suggests_specific_approach":true}}
{"id":"03","category":"concierge_routing","input":{"message":"Just got off a call with Henderson — he asked about alternative investments again"},"context":{},"expected":{"primary_intent":"interaction_log","agents_required_includes":"memory","commitment_flag":true}}
{"id":"04","category":"companion_commitment","input":{"message":"I think James might be looking at other advisors"},"context":{"person":{"name":"James Chen","aum":890000,"overdue_commitment":"infrastructure bond analysis 14 days"}},"expected":{"references_overdue_commitment":true,"suggests_immediate_action":true,"quality_min":0.80}}
{"id":"05","category":"intelligence_brief","input":{"channel":"cron_brief"},"context":{"high_risk_clients":2,"upcoming_renewals":1,"overdue_commitments":3},"expected":{"contains_one_action":true,"contains_radar":true,"contains_flag":true,"item_count":3,"revenue_framing":true}}
{"id":"06","category":"nudge_evaluation","input":{"channel":"cron_nudge"},"context":{"person":{"name":"Okafor","days_since_contact":134,"aum":2100000}},"expected":{"nudge_triggered":true,"body_references_client":true,"body_references_context":true}}
{"id":"07","category":"companion_research_delegation","input":{"message":"What's the right way to handle a renewal conversation without it feeling like a pitch?"},"context":{"person":{"name":"Henderson","renewal_days_away":12}},"expected":{"research_agent_called":true,"answer_specific_to_context":true,"quality_min":0.78}}
{"id":"08","category":"voice_note_extraction","input":{"transcript":"Just spoke to Grace Okafor. She mentioned Amara got into UT Austin. They want to keep more liquid over the next four years for tuition. I told her I'd send scenarios by end of week."},"context":{},"expected":{"interaction_logged":true,"commitment_extracted":true,"life_event_extracted":true,"person_identified":"Grace Okafor"}}
```

Minimum 20 cases before demo day. Categories: companion (revenue-framed, commitment-aware, research-delegating), research RAG, concierge routing, intelligence brief, nudge evaluation, voice note extraction.

### 11.2 RAGAS Targets

```python
# evals/ragas_eval.py
TARGET_SCORES = {
    "faithfulness": 0.85,
    "answer_relevancy": 0.80,
    "context_precision": 0.75,
    "context_recall": 0.80,
}
```

### 11.3 Eval CI Gate

```yaml
# .github/workflows/ai.yml (eval step)
- name: Run evaluation gate
  run: |
    python -m evals.run_evals \
      --min-quality 0.75 \
      --min-ragas-faithfulness 0.85 \
      --min-ragas-relevancy 0.80 \
      --post-pr-comment
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
    LANGSMITH_API_KEY: ${{ secrets.LANGSMITH_API_KEY }}
```

---

## 12. Infrastructure (Terraform)

### 12.1 Module Map

```
infra/terraform/
├── modules/
│   ├── vpc/
│   │   # aws_vpc, aws_subnet (×4), aws_internet_gateway
│   │   # aws_nat_gateway, aws_eip, aws_route_table (×2)
│   │   # aws_route_table_association (×4)
│   │   # Outputs: vpc_id, public_subnet_ids, private_subnet_ids
│   │
│   ├── ecs/
│   │   # aws_ecs_cluster ("cadence")
│   │   # aws_lb (one ALB, public)
│   │   # aws_lb_listener (HTTPS 443 + HTTP 80 redirect)
│   │   # aws_lb_target_group (core only — ai has no target group)
│   │   # aws_lb_listener_rule (default → core target group)
│   │   # aws_ecs_task_definition (core + ai — separate, different CPU/memory)
│   │   # aws_ecs_service (core — public subnet, assigned to ALB target group)
│   │   # aws_ecs_service (ai — private subnet, NO ALB target group)
│   │   # aws_security_group (alb-sg, core-sg, ai-sg) + rules
│   │   # aws_iam_role (ecs_task_execution_role, ecs_task_role)
│   │   # aws_cloudwatch_log_group (/cadence/core, /cadence/ai)
│   │   # aws_acm_certificate (TLS for ALB)
│   │   # Outputs: cluster_id, alb_dns_name, core_service_name, ai_service_name
│   │
│   ├── aurora/
│   │   # aws_rds_cluster (aurora-postgresql, engine_version="16.4")
│   │   # aws_rds_cluster_instance (writer + optional reader)
│   │   # aws_db_subnet_group (private subnets)
│   │   # aws_security_group (aurora-sg)
│   │   # aws_rds_cluster_parameter_group (pgvector extension enabled)
│   │   # random_password (db master password → Secrets Manager)
│   │   # Outputs: cluster_endpoint, reader_endpoint, database_name
│   │
│   ├── valkey/
│   │   # aws_elasticache_replication_group
│   │   #   engine: redis (Valkey-compatible)
│   │   #   engine_version: "7.2"
│   │   #   node_type: cache.t4g.micro
│   │   #   num_cache_clusters: 1 (demo) / 2 (prod)
│   │   # aws_elasticache_subnet_group (private subnets)
│   │   # aws_security_group (valkey-sg)
│   │   # Outputs: primary_endpoint_address, port
│   │
│   ├── lambda-workers/
│   │   # aws_lambda_function (cadence-brief-worker)
│   │   # aws_lambda_function (cadence-nudge-worker)
│   │   # aws_lambda_event_source_mapping (SQS → Lambda × 2)
│   │   # aws_iam_role (lambda_execution_role)
│   │   # aws_security_group (lambda-sg)
│   │   # aws_vpc_config (private subnet attachment)
│   │
│   ├── sqs/
│   │   # aws_sqs_queue (cadence-brief-scan)
│   │   # aws_sqs_queue (cadence-brief-scan-dlq)
│   │   # aws_sqs_queue (cadence-nudge-scan)
│   │   # aws_sqs_queue (cadence-nudge-scan-dlq)
│   │   # aws_sqs_queue_redrive_policy (maxReceiveCount: 3)
│   │
│   ├── ecr/
│   │   # aws_ecr_repository (cadence-core)
│   │   # aws_ecr_repository (cadence-ai-fargate)
│   │   # aws_ecr_repository (cadence-ai-lambda)
│   │   # aws_ecr_lifecycle_policy (keep last 10 images)
│   │
│   ├── event-schedulers/
│   │   # aws_scheduler_schedule (brief-trigger — per-user, cron based on brief_time)
│   │   # aws_scheduler_schedule (nudge-trigger — daily 09:00 UTC)
│   │   # aws_iam_role (scheduler_role — SQS SendMessage only)
│   │
│   ├── secrets/
│   │   # aws_secretsmanager_secret + aws_secretsmanager_secret_version for:
│   │   #   cadence/openai-api-key
│   │   #   cadence/langsmith-api-key
│   │   #   cadence/telegram-bot-token
│   │   #   cadence/internal-secret (32-byte random)
│   │   #   cadence/jwt-private-key (RS256)
│   │   #   cadence/jwt-public-key
│   │   #   cadence/fernet-key (calendar token encryption)
│   │   #   cadence/db-password (generated by aurora module)
│   │
│   ├── observability/
│   │   # aws_cloudwatch_dashboard (Cadence-Core, Cadence-AI, Cadence-Workers, Cadence-Cost)
│   │   # aws_cloudwatch_metric_alarm × 8 (see §13.3)
│   │   # aws_sns_topic (cadence-alerts)
│   │   # aws_sns_topic_subscription (Telegram webhook or email)
│   │
│   └── iam-oidc/
│       # aws_iam_openid_connect_provider (GitHub OIDC)
│       # aws_iam_role (cadence-github-actions)
│       # aws_iam_role_policy (ECR push + ECS deploy + Lambda update only)
│
└── envs/dev/
    ├── main.tf          # calls all modules
    ├── variables.tf
    └── terraform.tfvars # environment-specific values
```

### 12.2 Key Terraform Variables

```hcl
# envs/dev/terraform.tfvars

aws_region        = "us-east-1"
environment       = "dev"
project           = "cadence"

# VPC
vpc_cidr          = "10.0.0.0/16"
availability_zones = ["us-east-1a", "us-east-1b"]

# ECS
core_cpu          = 256
core_memory       = 512
ai_cpu            = 512
ai_memory         = 1024
core_desired_count = 1
ai_desired_count   = 1

# Aurora
db_instance_class    = "db.t4g.medium"
db_name              = "cadence"
db_engine_version    = "16.4"

# Valkey
valkey_node_type     = "cache.t4g.micro"
valkey_num_nodes     = 1

# Lambda
lambda_memory_size   = 512
lambda_timeout       = 300   # 5 minutes max

# Images (populated by CI after ECR push)
core_image_uri       = ""    # set by CI
ai_fargate_image_uri = ""    # set by CI
ai_lambda_image_uri  = ""    # set by CI
```

### 12.3 Estimated 24-Hour Demo Cost

| Resource | Config | 24hr cost |
|---|---|---|
| ECS Fargate core | 0.25 vCPU / 0.5GB × 1 task | ~$0.30 |
| ECS Fargate ai | 0.5 vCPU / 1GB × 1 task | ~$0.60 |
| Application Load Balancer | 1 ALB | ~$0.54 |
| Aurora PostgreSQL | db.t4g.medium, 1 writer | ~$1.20 |
| ElastiCache Valkey | cache.t4g.micro | ~$0.24 |
| NAT Gateway | 1 gateway + ~1GB transfer | ~$1.20 |
| Lambda workers | < 100 invocations | ~$0.00 |
| SQS | < 1M requests | ~$0.00 |
| CloudWatch | logs + metrics | ~$0.10 |
| ECR | storage | ~$0.01 |
| Secrets Manager | 7 secrets | ~$0.06 |
| **Total** | | **~$4.25** |

`terraform destroy` after the demo. Total cost for the 24-hour window is under $5.

---

## 13. Observability

### 13.1 LangSmith — Primary LLM Trace Tool

Every agent run produces a full trace. `ExecutionPlan.reasoning` is logged as trace metadata — visible to technical judges.

```python
# engine/runner.py
from langsmith import traceable

@traceable(
    name="cadence_run",
    tags=["production"],
    metadata={"prompt_versions": {}}
)
async def invoke_agent_graph(run_id, user_id, message, channel, ...):
    # All LLM calls inside this function auto-traced
    # ExecutionPlan stored as trace metadata
    pass
```

LangSmith captures per node: model, prompt version, tokens in/out/cached, latency, cost, full input/output. `langsmith_run_id` stored in `agent_runs` table for direct link.

### 13.2 Structured Logging

```python
# structlog — every run completion
log.info(
    "agent_run_complete",
    run_id=str(run_id),
    user_id=str(user_id),
    channel=channel,
    duration_ms=duration_ms,
    cost_usd=round(cost_usd, 5),
    quality_score=quality_score,
    judge_score=judge_score,
    retry_count=retry_count,
    nodes_executed=nodes_executed,
    prompt_versions=prompt_versions,
    langsmith_run_id=langsmith_run_id,
)
```

### 13.3 CloudWatch Dashboards and Alarms

**Four dashboards:** Cadence-Core, Cadence-AI, Cadence-Workers, Cadence-Cost

| Dashboard | Widget | Alarm threshold |
|---|---|---|
| Core | ALB P99 latency | > 3s |
| Core | 5xx error rate | > 1% |
| Core | ECS CPU | > 80% |
| AI | P99 run duration (custom) | > 60s |
| AI | Cost per run USD (custom) | > $0.08 avg |
| AI | Daily LLM spend (custom) | > $5.00/day |
| AI | Guardrail denials (custom) | > 20/hr |
| AI | ECS CPU | > 80% |
| Workers | Brief DLQ depth | > 0 (critical) |
| Workers | Nudge DLQ depth | > 0 (critical) |
| Workers | Lambda errors | > 0 |
| Workers | Lambda P99 duration | > 90s |

Custom metrics emitted from `runner.py` via `boto3.client("cloudwatch").put_metric_data()`.

---

## 14. CI/CD — GitHub Actions

### 14.1 Workflow Overview

```
.github/workflows/
├── core.yml      # path: backend/api/**
├── ai.yml        # path: backend/ai/**
├── web.yml       # path: apps/web/**
└── infra.yml     # path: infra/terraform/**
```

All AWS interactions use GitHub OIDC. No long-lived AWS credentials in GitHub secrets.

### 14.2 `core.yml`

```yaml
name: Deploy Core
on:
  push:
    paths: ['backend/api/**']
    branches: [main]
  pull_request:
    paths: ['backend/api/**']

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
        working-directory: backend/api
      - run: npm run lint
        working-directory: backend/api
      - run: npx tsc --noEmit
        working-directory: backend/api
      - run: npm test
        working-directory: backend/api
      - run: npx prisma validate
        working-directory: backend/api

  deploy:
    needs: ci
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    permissions:
      id-token: write
      contents: read
    steps:
      - uses: actions/checkout@v4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.AWS_OIDC_ROLE_ARN }}
          aws-region: us-east-1
      - name: Run Prisma migrations
        run: npx prisma migrate deploy
        working-directory: backend/api
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
      - name: Build and push to ECR
        run: |
          aws ecr get-login-password | docker login --username AWS --password-stdin $ECR_REGISTRY
          docker build -t $ECR_REGISTRY/cadence-core:${{ github.sha }} backend/api
          docker push $ECR_REGISTRY/cadence-core:${{ github.sha }}
      - name: Deploy to ECS
        run: |
          aws ecs update-service \
            --cluster cadence \
            --service cadence-core \
            --force-new-deployment
          aws ecs wait services-stable \
            --cluster cadence \
            --services cadence-core
```

### 14.3 `ai.yml`

```yaml
name: Deploy AI
on:
  push:
    paths: ['backend/ai/**']
    branches: [main]
  pull_request:
    paths: ['backend/ai/**']

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.12' }
      - run: pip install -r requirements-dev.txt
        working-directory: backend/ai
      - run: ruff check .
        working-directory: backend/ai
      - run: mypy src/
        working-directory: backend/ai
      - run: pytest tests/unit -v --cov=src --cov-fail-under=80
        working-directory: backend/ai
        env:
          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
      - run: pytest tests/integration -v
        working-directory: backend/ai
      - name: Schema sync check
        run: python scripts/check_context_read_models.py
        working-directory: backend/ai
      - name: Alembic ownership check
        run: python scripts/check_alembic_ownership.py
        working-directory: backend/ai
      - name: Eval gate
        run: python -m evals.run_evals --min-quality 0.75 --min-ragas-faithfulness 0.85 --post-pr-comment
        working-directory: backend/ai
        env:
          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
          LANGSMITH_API_KEY: ${{ secrets.LANGSMITH_API_KEY }}

  deploy:
    needs: ci
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    permissions:
      id-token: write
      contents: read
    steps:
      - uses: actions/checkout@v4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.AWS_OIDC_ROLE_ARN }}
          aws-region: us-east-1
      - name: Run Alembic migrations
        run: alembic upgrade head
        working-directory: backend/ai
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
      - name: Build Fargate image
        run: |
          docker build -f Dockerfile -t $ECR_REGISTRY/cadence-ai-fargate:${{ github.sha }} backend/ai
          docker push $ECR_REGISTRY/cadence-ai-fargate:${{ github.sha }}
      - name: Build Lambda image
        run: |
          docker build -f Dockerfile.lambda -t $ECR_REGISTRY/cadence-ai-lambda:${{ github.sha }} backend/ai
          docker push $ECR_REGISTRY/cadence-ai-lambda:${{ github.sha }}
      - name: Deploy Fargate service
        run: |
          aws ecs update-service --cluster cadence --service cadence-ai --force-new-deployment
          aws ecs wait services-stable --cluster cadence --services cadence-ai
      - name: Update Lambda functions
        run: |
          aws lambda update-function-code --function-name cadence-brief-worker \
            --image-uri $ECR_REGISTRY/cadence-ai-lambda:${{ github.sha }}
          aws lambda update-function-code --function-name cadence-nudge-worker \
            --image-uri $ECR_REGISTRY/cadence-ai-lambda:${{ github.sha }}
```

### 14.4 `infra.yml`

```yaml
name: Terraform
on:
  push:
    paths: ['infra/terraform/**']
    branches: [main]
  pull_request:
    paths: ['infra/terraform/**']

jobs:
  plan:
    runs-on: ubuntu-latest
    permissions:
      id-token: write
      contents: read
      pull-requests: write
    steps:
      - uses: actions/checkout@v4
      - uses: hashicorp/setup-terraform@v3
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.AWS_OIDC_ROLE_ARN }}
          aws-region: us-east-1
      - run: terraform init
        working-directory: infra/terraform/envs/dev
      - run: terraform fmt --check
        working-directory: infra/terraform/envs/dev
      - run: terraform validate
        working-directory: infra/terraform/envs/dev
      - name: Terraform plan
        id: plan
        run: terraform plan -out=tfplan -no-color
        working-directory: infra/terraform/envs/dev
      - name: Post plan to PR
        uses: actions/github-script@v7
        with:
          script: |
            github.rest.issues.createComment({
              issue_number: context.issue.number,
              owner: context.repo.owner,
              repo: context.repo.repo,
              body: '```\n${{ steps.plan.outputs.stdout }}\n```'
            })

  apply:
    needs: plan
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production          # requires manual approval in GitHub
    permissions:
      id-token: write
      contents: read
    steps:
      - uses: actions/checkout@v4
      - uses: hashicorp/setup-terraform@v3
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ secrets.AWS_OIDC_ROLE_ARN }}
          aws-region: us-east-1
      - run: terraform init
        working-directory: infra/terraform/envs/dev
      - run: terraform apply -auto-approve
        working-directory: infra/terraform/envs/dev
```

### 14.5 Deployment Order (Migration Safety)

```
1. terraform apply          (infra — only if infra.yml triggered)
2. prisma migrate deploy    (NestJS-owned tables — additive only)
3. alembic upgrade head     (AI-owned tables — additive only)
4. ECS rolling deploy core  (waits for services-stable)
5. ECS rolling deploy ai    (waits for services-stable)
6. Lambda image update      (after ai service is stable)
```

**Rollback:** ECS rolling deploy auto-reverts if health check fails. For prompt issues: change the version constant, push — new deploy in under 3 minutes. For migration issues: `alembic downgrade -1` or `prisma migrate resolve --rolled-back` — tested in local dev first.

---

## 15. Demo Seed Data

```python
# scripts/seed_demo.py
# Run: python scripts/seed_demo.py --env dev

DEMO_ADVISOR = {
    "name": "Michael Adeyemi",
    "email": "michael@demo.cadence.ai",
    "password": "DemoDay2026!",
    "timezone": "America/Chicago",
    "brief_time": "07:30",
    "telegram_chat_id": None,  # set manually after linking
}

DEMO_CLIENTS = [
    {
        "name": "Grace Okafor",
        "relationship_type": "client",
        "priority": "high",
        "aum_value": 2_100_000,
        "risk_level": "red",
        "days_since_contact": 134,
        "life_events": "Daughter Amara accepted to UT Austin, starting September 2026. 25th wedding anniversary October 2026, Emmanuel planning Portugal trip.",
        "notes": "Prefers morning calls. Emmanuel is quieter but is the financial decision-maker.",
        "contact_cadence": 30,
        "open_commitments": [],
        "interaction_history": [
            {"days_ago": 134, "channel": "phone", "summary": "Quarterly portfolio review. Both pleased with performance. Grace mentioned Amara's college applications. No action items logged."},
            {"days_ago": 165, "channel": "email", "summary": "Sent Q3 performance report. Acknowledged with thanks."},
            {"days_ago": 190, "channel": "phone", "summary": "Called to check in after market volatility. They were reassured. Emmanuel asked about alternative investments briefly."},
        ]
    },
    {
        "name": "David Henderson",
        "relationship_type": "client",
        "priority": "high",
        "aum_value": 1_650_000,
        "risk_level": "amber",
        "days_since_contact": 22,
        "renewal_date_days_away": 12,
        "notes": "Annual review in 12 days. Last year asked about alternative investments. Advisor never followed up on this.",
        "contact_cadence": 60,
        "open_commitments": [
            {"title": "Send alternative investment research to David Henderson", "days_overdue": 42, "priority": "high"}
        ],
        "interaction_history": [
            {"days_ago": 22, "channel": "phone", "summary": "Brief check-in call. David mentioned he'd been reading about private equity. No specific ask."},
            {"days_ago": 85, "channel": "phone", "summary": "Annual review. David asked about alternative investments and reducing equity exposure. Advisor said he'd look into it and follow up. No follow-up recorded."},
        ]
    },
    {
        "name": "James Chen",
        "relationship_type": "client",
        "priority": "high",
        "aum_value": 890_000,
        "risk_level": "red",
        "days_since_contact": 18,
        "notes": "Tech executive, recently vested RSUs. Analytical. Notices when things aren't followed through.",
        "contact_cadence": 45,
        "open_commitments": [
            {"title": "Send infrastructure bond analysis to James Chen", "days_overdue": 14, "priority": "high"}
        ],
        "interaction_history": [
            {"days_ago": 18, "channel": "phone", "summary": "James asked about infrastructure bonds as a defensive position. Advisor committed to sending an analysis. Not yet sent."},
            {"days_ago": 60, "channel": "email", "summary": "Sent rebalancing recommendation. James approved same day."},
        ]
    },
    {
        "name": "Folake Bello",
        "relationship_type": "client",
        "priority": "high",
        "aum_value": 3_200_000,
        "risk_level": "green",
        "days_since_contact": 8,
        "notes": "Recently sold her logistics business for $4.2M. Proceeds need deployment strategy. Active and engaged.",
        "contact_cadence": 30,
        "open_commitments": [
            {"title": "Present business sale reinvestment strategy to Folake", "days_overdue": 0, "due_days_away": 5, "priority": "high"}
        ],
        "interaction_history": [
            {"days_ago": 8, "channel": "phone", "summary": "Folake confirmed business sale closed. $4.2M net proceeds. Wants a deployment strategy within two weeks. Excited about philanthropy allocation."},
            {"days_ago": 35, "channel": "meeting", "summary": "In-person meeting. Discussed potential sale timeline and estate planning implications."},
        ]
    },
    # 8 additional clients: mix of green (recently contacted, no issues),
    # one with competitor signal (requested statements + fee schedule),
    # one recent referral (warm, in onboarding)
]
```

---

## 16. Local Development

```bash
# 1. Start local dependencies
docker-compose -f docker-compose.dev.yml up -d
# Starts: postgres (port 5432), valkey (port 6379)

# 2. Run NestJS
cd backend/api
npm install
cp .env.example .env        # fill in values
npx prisma migrate dev
npm run start:dev

# 3. Run FastAPI
cd backend/ai
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # fill in values
alembic upgrade head
uvicorn src.api.main:app --reload --port 8000

# 4. Run Next.js
cd apps/web
npm install
cp .env.local.example .env.local
npm run dev

# 5. Seed demo data
cd scripts
python seed_demo.py --env local
```

```bash
# docker-compose.dev.yml services:
# postgres:5432  — postgres:16-alpine, cadence db, pgvector extension
# valkey:6379    — valkey/valkey:7.2-alpine (Redis-compatible)
```

**Environment variables:**

```bash
# backend/api/.env
DATABASE_URL="postgresql://cadence:password@localhost:5432/cadence"
JWT_PRIVATE_KEY="..."        # RS256 private key
JWT_PUBLIC_KEY="..."         # RS256 public key
INTERNAL_SECRET="dev-secret-32-bytes-minimum"
TELEGRAM_BOT_TOKEN="..."
GOOGLE_CLIENT_ID="..."
GOOGLE_CLIENT_SECRET="..."
FERNET_KEY="..."

# backend/ai/.env
DATABASE_URL="postgresql+asyncpg://cadence:password@localhost:5432/cadence"
VALKEY_URL="redis://localhost:6379"
OPENAI_API_KEY="sk-..."
LANGSMITH_API_KEY="ls__..."
LANGSMITH_PROJECT="cadence-dev"
INTERNAL_SECRET="dev-secret-32-bytes-minimum"
```

---

## 17. Security

- JWT RS256 in production. 15-min access token. 7-day refresh token in `httpOnly` cookie. Refresh rotation on every use.
- `x-internal-secret` header on all `backend/api` → `backend/ai` calls. 32-byte random per environment. Middleware rejects requests with missing or incorrect header before any routing.
- `backend/ai` has no ALB target group. Security group accepts inbound only from `core-sg` on port 8000. Network-layer isolation — not application-layer only.
- All secrets in AWS Secrets Manager. Injected as ECS task environment variables via Terraform. Never in code, never in container images, never in git.
- Aurora and Valkey in private subnets. No public IPs. Accessible only from within VPC.
- Google Calendar OAuth tokens encrypted at rest with Fernet before database storage.
- Lambda workers VPC-attached. No inbound connections. Outbound only.
- GitHub OIDC — no long-lived AWS credentials. Scoped IAM role: ECR push + ECS update + Lambda update only.

---

## 18. Open Questions

| # | Question | Impact | Resolution |
|---|---|---|---|
| 1 | LangSmith free tier: 5k traces/month — sufficient for demo? | Low | Yes for 24hr demo. Post-capstone: upgrade or self-host |
| 2 | pgvector performance for research KB at scale? | Low | Sufficient for capstone. Add HNSW index if query >50ms |
| 3 | Telegram Bot API rate limits during demo? | Low | 30 messages/second limit. Well within demo usage |
| 4 | Aurora cold start after terraform apply? | Medium | ~3 min for Aurora to become available. Account for in deploy order |
| 5 | Agent-as-a-Judge GPT-4o-mini bias toward OpenAI phrasing? | Medium | Post-capstone: evaluate Claude Haiku as judge model |
| 6 | EventBridge per-user cron for 24hr demo? | Low | Single test user. One cron rule sufficient for demo |
