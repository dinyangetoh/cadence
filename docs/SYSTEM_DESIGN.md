# Cadence — System Design

**Version:** 1.0  
**Date:** 2026-04-22  
**Status:** Approved for implementation

---

## 1. Overview

Cadence is an AI-powered relationship intelligence platform. Users maintain a network of people, log interactions, and receive AI-generated nudges, daily briefs, and contextual relationship advice via a conversational assistant.

The system is split into three layers:

| Layer | Technology | Responsibility |
|---|---|---|
| **Core API** | NestJS (Node.js) | Auth, accounts, all business CRUD, public API surface |
| **AI Engine** | Python (FastAPI + LangGraph) | Agent graph execution, research, embeddings, SSE streaming |
| **Workers** | Python (AWS Lambda) | Async scheduled jobs — brief generation, nudge delivery |

The Core API is the only publicly-exposed backend. The AI Engine is internal-only, accessible exclusively through the Core API via a private ALB.

---

## 2. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                          CLIENT LAYER                               │
│                                                                     │
│   Browser / Mobile          Telegram Bot                           │
└──────────┬──────────────────────┬──────────────────────────────────┘
           │ HTTPS                │ Webhook
           ▼                      ▼
┌──────────────────────────────────────────────────────────────────────┐
│                        PUBLIC ALB  (AWS)                             │
└──────────────────────────────┬───────────────────────────────────────┘
                               │
           ┌───────────────────▼──────────────────────┐
           │     ECS Fargate — services/core            │
           │     NestJS  ·  port 3000                  │
           │     256 vCPU  ·  512 MB                   │
           │                                           │
           │  Auth  People  Commitments  Calendar      │
           │  Chat (thread mgmt + SSE proxy)           │
           │  Telegram  Briefs (read)  Settings        │
           └──────┬──────────────────────┬─────────────┘
                  │                      │
     DB reads /   │                      │  POST /internal/invoke
     Prisma ORM   │                      │  GET  /internal/stream/{id}
                  │                      │
                  │             ┌────────▼──────────────────────────────┐
                  │             │   Internal ALB  (private, VPC-only)   │
                  │             └────────┬──────────────────────────────┘
                  │                      │
                  │          ┌───────────▼──────────────────────────────┐
                  │          │   ECS Fargate — services/ai               │
                  │          │   FastAPI  ·  port 8000                  │
                  │          │   512 vCPU  ·  1024 MB                   │
                  │          │   ALB sticky sessions (SSE affinity)     │
                  │          │                                          │
                  │          │  LangGraph agent graph                   │
                  │          │  Research KB  Embeddings  SSE bus        │
                  │          └──────────────────────────────────────────┘
                  │
           ┌──────▼────────────────────────────────────────────────────┐
           │                   AWS Aurora PostgreSQL 16.4               │
           │                                                           │
           │   NestJS-owned tables        AI-owned tables              │
           │   (Prisma migrations)        (Alembic migrations)         │
           └───────────────────────────────────────────────────────────┘
                  │
           ┌──────▼──────────────┐
           │   AWS Valkey         │  Redis-compatible
           │   (ElastiCache)      │  SSE event bus  ·  idempotency cache
           └─────────────────────┘

 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  ASYNC WORKER PATH  ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─

  EventBridge Scheduler
        │  (cron)
        ▼
  SQS Queues
  ├── brief-scan
  └── nudge-scan
        │
        ▼
  Lambda — services/ai workers/
  ├── brief.py    Runs LangGraph → writes DailyBrief row
  └── nudge.py    Evaluates relationships → sends Telegram nudge

  Separate container image (Dockerfile.lambda)
  Shares AI engine code — no FastAPI runtime overhead
```

---

## 3. Repository Structure

```
cadence/
├── services/
│   ├── core/                  # NestJS — public API
│   └── ai/                    # Python — AI engine + Lambda workers
│
├── apps/
│   └── web/                   # Next.js — frontend (deployed to S3 + CloudFront)
│
├── packages/
│   └── types/                 # Shared TypeScript types (NestJS ↔ web)
│
├── infra/
│   └── terraform/
│       ├── modules/
│       │   ├── ecs/           # Fargate services + ALBs
│       │   ├── lambda-workers/
│       │   ├── aurora/
│       │   ├── valkey/
│       │   ├── sqs/
│       │   ├── s3-cdn/
│       │   ├── ecr/
│       │   ├── event-schedulers/
│       │   ├── observability/
│       │   └── iam-oidc/
│       └── envs/
│           └── dev/
│
├── docs/
├── Makefile
├── docker-compose.dev.yml
└── turbo.json
```

---

## 4. Service Design

### 4.1 `services/core` — NestJS

The public API. Handles all auth, business-logic CRUD, and acts as the intelligent gateway for AI requests (idempotency, request persistence, response persistence).

```
services/core/
├── src/
│   ├── modules/
│   │   ├── auth/              # JWT access + refresh, signup/login/logout
│   │   ├── users/             # Profile, settings, model overrides
│   │   ├── people/            # CRM: contacts, relationship type, cadence
│   │   ├── interactions/      # Log entries: channel, summary, sentiment
│   │   ├── commitments/       # Tracked promises and follow-ups
│   │   ├── calendar/          # Google OAuth flow, token encryption/storage
│   │   ├── briefs/            # Read/list daily briefs (AI writes them)
│   │   ├── chat/
│   │   │   ├── chat.controller.ts    # Threads, messages, SSE proxy
│   │   │   ├── chat.service.ts       # Idempotency, message persistence
│   │   │   └── ai-client.service.ts  # HTTP client → internal AI engine
│   │   ├── telegram/          # Link/unlink flow, webhook receipt
│   │   └── notifications/     # Nudge log reads
│   ├── database/
│   │   └── prisma/
│   │       └── schema.prisma  # Single schema — NestJS-owned models only
│   ├── common/
│   │   ├── guards/            # JwtGuard, InternalSecretGuard
│   │   ├── decorators/        # @CurrentUser()
│   │   ├── interceptors/      # Logging, response transform
│   │   └── filters/           # Global HTTP exception handler
│   └── config/
│       ├── app.config.ts
│       ├── auth.config.ts
│       └── database.config.ts
└── test/
    ├── unit/
    └── e2e/
```

**Database access:** Prisma ORM with `@prisma/client`. All migrations owned here for business tables.

**Chat flow (Core's role):**
1. Validate JWT, resolve `user_id`
2. Write `ChatMessage` (role: user) to DB
3. Create idempotency record in Valkey (1hr TTL)
4. Call `ai-client.service.ts` → `POST /internal/invoke` on AI engine
5. Return `run_id` + `stream_url` to client (HTTP 202)
6. On completion callback: write `ChatMessage` (role: assistant) + `AgentRun` row

**SSE proxying:** NestJS proxies the `GET /chat/stream/{run_id}` endpoint transparently to the AI engine's internal ALB. The AI engine holds the in-memory SSE queue; NestJS is a pass-through for the stream.

---

### 4.2 `services/ai` — Python (FastAPI on Fargate)

The AI engine. Never public. Accepts requests only from the Core API via internal ALB with `x-internal-secret` header validation.

```
services/ai/
├── src/
│   ├── graph/                 # LangGraph agent graph
│   │   ├── builder.py         # Constructs + compiles StateGraph
│   │   ├── router.py          # Conditional edge routing logic
│   │   ├── state.py           # CadenceState TypedDict
│   │   └── nodes/
│   │       ├── concierge.py   # Parses intent, builds ExecutionPlan
│   │       ├── memory.py      # Loads people/interactions context
│   │       ├── research.py    # Qdrant + web search RAG
│   │       ├── research_triage.py
│   │       ├── companion.py   # Main response generation
│   │       ├── intelligence.py # Brief synthesis
│   │       ├── nudge.py       # Relationship nudge evaluation
│   │       └── quality.py     # Self-evaluation + scoring
│   │
│   ├── engine/                # Orchestration (not AI logic)
│   │   ├── runner.py          # invoke_agent_graph(): drives graph, emits SSE events
│   │   └── sse.py             # In-memory SSE event bus per run_id
│   │
│   ├── api/                   # Internal FastAPI — not public
│   │   ├── main.py            # App factory, lifespan (graph + Valkey init)
│   │   ├── deps.py
│   │   ├── middleware.py      # InternalSecretMiddleware
│   │   └── routes/
│   │       ├── chat.py        # POST /internal/invoke, GET /internal/stream/{id}
│   │       └── health.py
│   │
│   ├── workers/               # Lambda entry points (no FastAPI)
│   │   ├── brief.py           # run_daily_brief_for_user()
│   │   ├── nudge.py           # run_nudge_scan()
│   │   └── lambda_handler.py  # AWS Lambda dispatcher → routes to brief/nudge
│   │
│   ├── knowledge/             # RAG pipeline
│   │   ├── qdrant.py          # Vector store client
│   │   └── embeddings.py      # OpenAI embedding generation
│   │
│   ├── db/
│   │   ├── session.py         # Async SQLAlchemy engine + session factory
│   │   ├── models/
│   │   │   ├── ai_owned.py    # AgentRun, AgentStep, ChatThread, ChatMessage,
│   │   │   │                  # EmbeddingRow, ResearchKb, DailyBrief, NudgeLog
│   │   │   └── context_read.py # Person, Interaction, Commitment, User
│   │   │                       # (read-only — owned + migrated by NestJS)
│   │   └── repos/
│   │       ├── context.py     # Reads people/interactions for agent memory node
│   │       ├── agent_runs.py
│   │       ├── briefs.py
│   │       └── nudge.py
│   │
│   └── config/
│       └── settings.py        # Pydantic Settings — all env vars
│
├── alembic/                   # Migrations for AI-owned tables only
│   └── versions/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── evals/
│       ├── datasets/golden.jsonl
│       └── run_ragas.py
│
└── scripts/                   # One-off admin scripts (not production code)
    ├── seed_demo.py
    └── dump_openapi.py
```

**Why FastAPI on Fargate (not Lambda):**  
The AI engine holds per-run SSE event queues in-memory. Lambda instances are ephemeral and stateless per invocation — an SSE subscriber hitting a different Lambda instance would never receive the events. Fargate maintains a persistent process with a stable memory address for the queue lifetime. ALB sticky sessions (cookie-based, 24hr TTL) ensure clients stay routed to the same task.

---

### 4.3 Workers — Lambda

Scheduled async jobs that run the same LangGraph engine without the FastAPI HTTP layer.

```
Trigger path:
EventBridge Scheduler (cron)
  → SQS (brief-scan / nudge-scan)
    → Lambda (lambda_handler.py)
      → brief.py / nudge.py
        → invoke_agent_graph() [same runner as Fargate AI service]
          → Writes DailyBrief / NudgeLog rows to Aurora
```

Workers share the `services/ai/` codebase but use `Dockerfile.lambda` — a slimmer image that installs the Lambda runtime adapter instead of uvicorn. No HTTP server, no SSE bus.

---

### 4.4 `apps/web` — Next.js (S3 + CloudFront)

Static export served from S3 + CloudFront. All API calls go to the public ALB (NestJS).

```
apps/web/
├── app/
│   ├── (auth)/                # Unauthenticated: /login, /signup
│   └── (app)/                 # Authenticated route group
│       ├── layout.tsx          # AppShell (sidebar, nav) lives here
│       ├── inbox/page.tsx
│       ├── people/page.tsx
│       ├── commitments/page.tsx
│       └── settings/page.tsx
└── src/
    ├── components/
    │   ├── ui/                 # Shared primitives: Button, Input, Modal, Card
    │   └── features/           # Feature-scoped: chat/, people/, commitments/
    ├── lib/
    │   ├── api.ts              # Typed API client (auto-generated from OpenAPI spec)
    │   ├── session.ts
    │   └── stream.ts           # useEventStream hook
    └── store/
        ├── store.ts
        ├── hooks.ts
        └── api/                # RTK Query endpoints per domain
```

---

## 5. Data Model & Ownership

Tables are owned by the service that writes and migrates them. Ownership determines which service runs schema migrations — not which service can read.

### NestJS-owned (Prisma migrations)

| Table | Description |
|---|---|
| `users` | Accounts: email, password_hash, telegram_id, timezone |
| `user_settings` | Model overrides, inbox preferences |
| `people` | CRM contacts: name, relationship type, cadence, notes |
| `interactions` | Logged events: channel, summary, sentiment, occurred_at |
| `commitments` | Tracked promises: title, due_date, status, related_people |
| `calendar_connections` | Google OAuth tokens (encrypted), scope, expiry |
| `telegram_links` | One-time link tokens for Telegram account binding |

### AI-owned (Alembic migrations)

| Table | Description |
|---|---|
| `chat_threads` | Conversation containers: user_id, channel, title |
| `chat_messages` | Individual messages: role, content, agent_run_id |
| `agent_runs` | Execution records: cost_usd, quality_score, plan, status |
| `agent_steps` | Per-node telemetry: model, tokens, latency |
| `embeddings` | pgvector embeddings for people/interactions (1536-dim) |
| `research_kb` | Qdrant-backed research snippets with embeddings |
| `daily_briefs` | AI-generated daily summaries: body, day (unique per user/day) |
| `nudge_log` | Sent nudge records: kind, day (unique per user/day/kind) |

**Rule:** `services/ai/db/models/context_read.py` contains SQLAlchemy models for NestJS-owned tables (Person, Interaction, Commitment, User). These models are read-only — no Alembic migrations reference them. Any schema change to those tables is driven by a Prisma migration in `services/core`.

---

## 6. Infrastructure

### Compute

| Resource | Config | Notes |
|---|---|---|
| ECS Fargate — `services/core` | 256 vCPU / 512 MB | Public ALB, port 3000 |
| ECS Fargate — `services/ai` | 512 vCPU / 1024 MB | Internal ALB, port 8000, sticky sessions |
| Lambda — workers | Default memory | SQS event source mapping |

### Storage & Messaging

| Resource | Purpose |
|---|---|
| Aurora PostgreSQL 16.4 | Primary DB — pgvector extension enabled |
| Valkey (ElastiCache) | SSE event bus, idempotency cache |
| SQS `brief-scan` | Triggers brief generation Lambda |
| SQS `nudge-scan` | Triggers nudge evaluation Lambda |
| SQS `interaction-ingest` | Reserved for future async interaction processing |
| S3 + CloudFront | Web static assets |
| ECR (×3 repos) | `core` image, `ai-fargate` image, `ai-lambda` image |
| Qdrant | Vector store for research knowledge base |

### Networking

```
Public Internet
  └── Public ALB
        └── ECS services/core (public subnet, assigned public IP)
              └── Internal ALB (private, VPC-only)
                    └── ECS services/ai (private routing)

Lambda workers
  └── VPC-attached (same security group as ECS tasks)
        └── Aurora + Valkey (private subnets)
```

### Scheduled Jobs

```
EventBridge Scheduler → SQS brief-scan → Lambda brief worker
                                          (runs at user's configured brief_time)

EventBridge Scheduler → SQS nudge-scan → Lambda nudge worker
                                          (runs daily, evaluates overdue contacts)
```

---

## 7. LangGraph Agent Flow

```
User message
    │
    ▼
[concierge]  → Parses intent, builds ExecutionPlan {agentsRequired, urgency}
    │
    ▼
[memory]     → Loads people context, past interactions, open commitments
    │
    ├── channel == "cron_brief" ──► [intelligence] → Brief synthesis
    ├── channel == "cron_nudge" ──► [nudge]        → Nudge evaluation
    ├── "research" in agentsRequired → [research] → [companion]
    └── default ─────────────────► [companion]    → Response generation
                                                        │
                                                        ▼
                                                   [quality]  → Self-score (0–1)
                                                        │
                                                       END
```

Each node emits an SSE `node_start` / `node_end` event via `engine/sse.py`. The client receives a live execution trace.

---

## 8. Key Design Decisions & Trade-offs

### 8.1 Two-service backend (NestJS + Python) vs. monolith

**Decision:** Split by capability boundary — NestJS for business logic, Python for AI.

| Pro | Con |
|---|---|
| Python has the best AI/ML ecosystem (LangGraph, LangChain, pgvector, RAGAS) | Two languages to maintain |
| NestJS has mature auth, DI, Prisma, validation — faster CRUD iteration | Service-to-service latency on every chat request (+1 internal HTTP hop) |
| Each service scales independently (AI is CPU/memory heavier) | Distributed tracing required to correlate a request end-to-end |
| Clear ownership boundary reduces merge conflicts | Shared DB requires discipline around migration ownership |

**Mitigation:** Internal ALB keeps the HTTP hop within the VPC (~1ms). Shared Valkey correlation IDs link traces across services.

---

### 8.2 AI Engine on Fargate (not Lambda)

**Decision:** FastAPI + LangGraph runs on ECS Fargate.

| Pro | Con |
|---|---|
| Persistent in-memory SSE event bus — clients stay connected to the same process | Always-on cost — minimum 1 running task even at zero traffic |
| No cold start during streaming (Lambda cold starts interrupt SSE) | Fargate task startup (~30s) is not suitable for bursty cold-path traffic |
| Warm LangGraph graph object — no re-compilation per request | Over-provisioning risk: 512 vCPU / 1024 MB may be under- or over-sized |
| Long-running async coroutines work naturally | Scaling is coarser than Lambda (task granularity, not request granularity) |

**Mitigation:** ALB sticky sessions (lb_cookie, 24hr TTL) bind a client's SSE subscription to the Fargate task that started their run. This is a hard requirement given the in-memory queue design. If SSE is later moved to Valkey pub/sub, Lambda becomes viable for the AI engine too.

---

### 8.3 Workers on Lambda (not Fargate)

**Decision:** Brief and nudge jobs are Lambda functions triggered by SQS.

| Pro | Con |
|---|---|
| Cost-efficient — pay per invocation, not per-hour like Fargate | 15-minute execution limit (acceptable: brief generation is <2 min) |
| Auto-scales per SQS message without capacity planning | Cold starts add latency (~2–5s for Python with dependencies) |
| Isolated failure per user — one user's failure doesn't block others | Lambda container image size must be minimised for startup speed |
| EventBridge scheduler is simpler than running a cron within Fargate | VPC attachment adds cold start time and requires NAT for external calls |

**Mitigation:** Workers use `Dockerfile.lambda` (no uvicorn, no FastAPI) to minimise image size and cold start. Provisioned concurrency can be added if cold start latency becomes a user-visible problem.

---

### 8.4 Prisma (NestJS) + SQLAlchemy/Alembic (Python) on shared DB

**Decision:** Two ORMs, two migration tools, one PostgreSQL instance.

| Pro | Con |
|---|---|
| Each service uses the idiomatic ORM for its language | Risk of migration collision if both services run at the same time |
| Prisma's type-safe client generation fits NestJS DI perfectly | Python `context_read.py` models must be manually kept in sync with Prisma schema |
| Alembic handles pgvector column types that Prisma cannot express natively | Two migration histories to reason about during incidents |

**Mitigation:**  
- CI gate: Alembic migrations must not reference tables in the Prisma schema (and vice versa). A lint check enforces this.  
- Deployment order: NestJS Prisma migrations run first; Python Alembic migrations run second.  
- `context_read.py` models carry a `# read-only — source of truth is Prisma schema` comment to prevent accidental Alembic generation.

---

### 8.5 In-memory SSE bus vs. Valkey pub/sub

**Decision:** Current design uses an in-memory `asyncio.Queue` per run, pinned to a Fargate task via ALB sticky sessions.

| In-memory (current) | Valkey pub/sub (alternative) |
|---|---|
| Zero latency, no serialisation overhead | Works across multiple Fargate tasks — no sticky sessions needed |
| Simpler code | Adds Valkey dependency on the streaming hot path |
| Requires sticky sessions — limits horizontal scale | Enables Lambda for AI engine (removes Fargate requirement) |
| Single-task failure loses all active SSE connections | Reconnect-safe: client uses `Last-Event-ID` to replay from Valkey stream |

**Migration path:** The `GET /chat/stream` endpoint already respects the `Last-Event-ID` header. If AI Fargate needs to scale beyond 2–3 tasks, move SSE events to a Valkey stream (`XADD`/`XREAD`) and remove the sticky session requirement. No client-side change required.

---

### 8.6 Shared PostgreSQL vs. per-service databases

**Decision:** Single Aurora PostgreSQL cluster, logical ownership enforced by convention.

| Shared DB | Per-service DB |
|---|---|
| Simpler ops — one backup, one connection pool | Hard service boundary — no direct cross-service reads |
| Python reads NestJS tables directly (zero latency for agent memory) | Requires API calls or event streaming for cross-service data |
| Joins work across ownership boundaries | More expensive (two Aurora clusters) |
| Schema coordination risk | Independent scaling and upgrade paths |

**Mitigation:** Python never writes to NestJS-owned tables. If services need to be split in future, the ownership boundary is already encoded in the model files and the migration history, making extraction tractable.

---

### 8.7 Static web (S3 + CloudFront) vs. SSR (e.g. Fargate)

**Decision:** Next.js static export deployed to S3 + CloudFront.

| Pro | Con |
|---|---|
| Zero compute cost for the frontend | No server-side rendering — all data fetching is client-side |
| Global CDN — low latency worldwide | Auth-gated pages require client-side redirect logic |
| No Fargate capacity for the web tier | Dynamic OG image generation or personalised pages are not possible |

**Acceptable for current stage.** If SEO or personalised SSR is needed, migrate to Vercel or a Fargate-based Next.js server.

---

## 9. Security Model

### Authentication
- JWT-based: short-lived access token (15 min) + long-lived refresh token (7 days, `httpOnly` cookie)
- Tokens signed with RS256 (asymmetric) in production; HS256 dev fallback
- Refresh rotation on every use — compromise of a refresh token invalidates the session

### Internal Service Security
- AI engine protected by `x-internal-secret` header (random 32-byte value per environment)
- Internal ALB is VPC-private — unreachable from the public internet
- Lambda workers share the same security group as ECS tasks — access Aurora/Valkey directly

### Secrets Management
- Secrets injected via ECS task environment variables (set via Terraform from AWS Secrets Manager or `random_password` resources)
- Calendar OAuth tokens encrypted at rest with Fernet (symmetric key in settings)
- No secrets in code or container images

### Network Isolation
- ECS tasks in public subnets with restrictive security groups (inbound from ALB only)
- Aurora and Valkey in private subnets — no public IP
- Lambda workers VPC-attached — cannot receive inbound connections

---

## 10. Observability

| Signal | Tooling |
|---|---|
| Structured logs | `structlog` (Python) + AWS CloudWatch Logs (separate log groups per service) |
| AI traces | LangSmith — full node-level traces, token counts, run URLs stored in `agent_runs` |
| Cost tracking | OpenAI callback accumulates `total_cost` per run; stored in `agent_runs.cost_usd` |
| Quality scoring | `quality` node self-evaluates each response (0–1 score) stored in `agent_runs.quality_score` |
| RAG evaluation | RAGAS evals in `tests/evals/` against `datasets/golden.jsonl` |
| SSE trace | Client receives live `node_start`/`node_end` events for every graph node |

---

## 11. CI/CD

Three independent pipelines, one per deployable unit:

```
.github/workflows/
├── core.yml      # NestJS: lint → test → build → push ECR → ECS rolling deploy
├── ai.yml        # Python: ruff → pytest → build (Fargate + Lambda images) → push ECR → ECS + Lambda deploy
└── web.yml       # Next.js: lint → build → S3 sync → CloudFront invalidation
```

GitHub OIDC role (`iam-oidc` module) allows GitHub Actions to assume an AWS IAM role without long-lived credentials. Permissions are scoped to ECR push and ECS service update only.

---

## 12. Local Development

```bash
docker-compose.dev.yml:
  postgres       # Aurora-compatible, port 5432
  valkey         # Redis-compatible, port 6379
  qdrant         # Vector store, port 6333

# Terminal 1 — Core API
cd services/core && npm run start:dev

# Terminal 2 — AI Engine
cd services/ai && uvicorn src.api.main:app --reload --port 8000

# Terminal 3 — Web
cd apps/web && npm run dev
```

Prisma migrations: `npx prisma migrate dev` from `services/core`  
Alembic migrations: `alembic upgrade head` from `services/ai`

---

## 13. Open Questions

| # | Question | Impact |
|---|---|---|
| 1 | SSE event bus: move to Valkey streams to enable AI Fargate horizontal scaling? | High — required if AI service needs >2 tasks |
| 2 | Should `interaction-ingest` SQS queue process Telegram messages asynchronously? | Medium — currently handled synchronously in the Telegram webhook route |
| 3 | Prisma does not natively support `pgvector`. Will Prisma's `Unsupported()` type be sufficient, or does AI engine need its own migration for `embeddings` table? | Low — `embeddings` is AI-owned; Alembic handles it. Only matters if NestJS ever needs to query embeddings directly |
| 4 | Static web export limits personalisation. At what user scale does SSR become worth the ops overhead? | Low now, revisit at 10k MAU |
| 5 | Lambda cold start for workers: is the 2–5s delay acceptable for brief delivery at the user's configured `brief_time`? | Low — briefs are background-generated, not real-time |
