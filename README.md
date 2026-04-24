# Cadence

**Relationship revenue protection for financial advisors.**

Cadence monitors an advisor's entire book of business, detects which client relationships are drifting toward revenue loss, and delivers daily prioritised intelligence through a web dashboard and Telegram. Not a CRM — an intelligence layer that protects what the CRM stores.

> *"Your CRM stores your clients. Cadence protects your revenue."*

---

## Table of Contents

- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [AI Architecture](#ai-architecture)
- [AI Concepts & Principles](#ai-concepts--principles)
- [Project Structure](#project-structure)
- [Installation & Local Development](#installation--local-development)
- [Environment Variables](#environment-variables)
- [Testing](#testing)
- [Evaluation](#evaluation)
- [Infrastructure & Deployment](#infrastructure--deployment)
- [Documentation](#documentation)

---

## Overview

Financial advisors managing 80–150 client relationships earn their living from those relationships. A client silent for 127 days, an unfulfilled six-week-old commitment, a missed life event — none of this shows up in a CRM report. By the time it becomes visible, the revenue is gone.

Cadence maintains a living intelligence layer across the book of business. Every morning it delivers a brief: the three highest-priority actions, nothing more. Throughout the day advisors can ask it anything about a client, log a call with a voice note, or ask for help preparing for a difficult conversation. When attention is needed and the advisor hasn't acted, Cadence nudges proactively — not a reminder, a contextual intervention grounded in the actual relationship.

**Target user:** Independent RIA, $10M–$200M AUM, 60–150 client relationships.

---

## Tech Stack

### AI Service (`backend/ai`)

| Layer | Technology |
|---|---|
| Language / Runtime | Python 3.12, managed with `uv` |
| API framework | FastAPI 0.115 + Uvicorn |
| Agent orchestration | LangGraph 0.2 (StateGraph, checkpointing) |
| LLM provider | OpenAI — GPT-4.1-mini (default), GPT-4.1 (companion), GPT-4o-mini (judge) |
| Embeddings | `text-embedding-3-small` (1536-dim) |
| Vector store | pgvector on Aurora PostgreSQL (primary), Qdrant (optional) |
| Database ORM | SQLModel + SQLAlchemy async + Alembic migrations |
| Cache / SSE bus | Redis/Valkey via async `redis` client |
| Web search | Tavily (preferred), DuckDuckGo fallback |
| Voice transcription | OpenAI Whisper |
| MCP server | FastMCP 2.0 (SSE transport at `/internal/mcp`) |
| Observability | LangSmith tracing, structlog |
| Eval | RAGAS (faithfulness + answer_relevancy), custom agent-as-a-judge |

### Gateway (`backend/api`)

| Layer | Technology |
|---|---|
| Language / Runtime | TypeScript, Node.js 20 |
| Framework | NestJS |
| ORM | Prisma (owns business domain tables) |
| Auth | JWT (access + refresh tokens, httpOnly cookies), bcrypt/argon2 |
| Cache / Rate limiting | Redis/Valkey |
| Integrations | Google Calendar OAuth, Telegram webhook |

### Web Dashboard (`apps/web`)

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router) |
| Auth | NextAuth |
| State / Data fetching | RTK Query (Redux Toolkit) |
| Real-time | SSE streaming (`useEventStream` / `useAuthenticatedSse`) |
| Type generation | OpenAPI codegen from FastAPI spec |
| Demo mode | Static mock data (`isDemoMode()` toggle) |

### Infrastructure

| Component | Technology |
|---|---|
| Compute | AWS ECS Fargate (Nest public subnet, FastAPI private subnet) |
| Database | Aurora PostgreSQL 16.4 + pgvector |
| Cache | ElastiCache Valkey |
| Queue | SQS (brief-scan, nudge-scan, interaction-ingest + DLQs) |
| Workers | AWS Lambda triggered by EventBridge cron |
| CDN / Frontend | Vercel |
| IaC | Terraform (100% — VPC, ALB, ECR, ECS, Aurora, Valkey, SQS, Lambda, CloudWatch, IAM OIDC) |
| CI/CD | GitHub Actions with OIDC (no long-lived AWS credentials) |
| Secrets | AWS Secrets Manager (production), env vars (dev) |

---

## AI Architecture

### System Topology

```
Browser / Mobile (Vercel)     Telegram Bot
         │ HTTPS                    │ Webhook
         ▼                          ▼
    Public ALB (HTTPS :443)
         │
         ▼
   NestJS Gateway (:3001)  ← Auth, CRUD, SSE proxy, Telegram handler
         │ x-internal-secret (VPC-internal only)
         ▼
  FastAPI AI Service (:8000)
  ┌────────────────────────────────────────────────────────┐
  │  LangGraph StateGraph                                  │
  │                                                        │
  │  START → guardrails → concierge → memory               │
  │                                       │                │
  │              ┌─ intelligence (cron_brief) → quality → judge │
  │              ├─ nudge (cron_nudge) → quality → judge   │
  │              ├─ companion (plan has no research) → quality → judge │
  │              └─ research_triage → research_hitl (plan includes research) │
  │                       ├─ research → companion → quality → judge │
  │                       └─ companion → quality → judge    │
  └────────────────────────────────────────────────────────┘
         │                          │
         ▼                          ▼
  Aurora PostgreSQL          Valkey (SSE bus)
  + pgvector
```

The FastAPI service has **no public ALB target group** — it is reachable only from Nest's security group via VPC-internal routing. Every proxied request carries `x-internal-secret`; the `InternalGateMiddleware` rejects requests missing it.

### The Five Agents

| Agent | Model | Role |
|---|---|---|
| **Concierge** | GPT-4.1-mini | Reads every incoming message and produces a dynamic `ExecutionPlan` — `primaryIntent`, `agentsRequired`, `sequence`, `contextNeeded`, `reasoning`. No hardcoded routing. |
| **Memory** | GPT-4.1-mini | Extracts people from messages, upserts to DB, embeds turns via `text-embedding-3-small`, semantic recall (pgvector cosine < 0.5, top 4). Builds full `relationship_context` for downstream agents. |
| **Intelligence** | GPT-4.1-mini | Generates the daily brief: three sections exactly — `one_action`, `radar`, `flag`. Reads all people, health scores, open commitments, and calendar snapshot. Persists to `daily_briefs`. |
| **Companion** | GPT-4.1 | Main conversational agent. Uses relationship context, brief, and research. Supports tool calls: `add_person`, `create_commitment`, `update_person_book_fields`. Streams SSE deltas. |
| **Nudge** | GPT-4.1-mini | Proactive nudge generation. Checks `nudge_log` for deduplication (max 2/advisor/day enforced via DB unique constraint). |

**Supporting nodes:** `research_triage` / `research_hitl` (entered only when Concierge puts `research` in the plan; HITL may confirm before live search), `research` (Tavily/DuckDuckGo → embed → retrieve → cite), `quality` (self-scores 0–1, retries companion up to 2× if < 0.70), `judge` (post-run scoring on helpfulness, empathy, groundedness, safety).

### LangGraph Node Map

```
backend/ai/src/graph/
├── builder.py          # StateGraph wiring — all 11 nodes and edges
├── state.py            # CadenceState — shared typed state schema
├── nodes/
│   ├── concierge.py    # ExecutionPlan via structured output
│   ├── memory.py       # Relationship graph + semantic recall
│   ├── intelligence.py # Daily brief generation + validation loop
│   ├── nudge.py        # Proactive nudge + deduplication
│   ├── research_triage.py
│   ├── research_hitl.py
│   ├── research.py     # Web search → embed → retrieve
│   ├── companion.py    # Conversational agent + tool calls + SSE
│   ├── quality.py      # Self-scoring + retry loop
│   └── judge.py        # Async post-run scoring
└── tools/
    ├── add_person.py
    ├── create_commitment.py
    └── update_person_book_fields.py
```

---

## AI Concepts & Principles

### Multi-Agent Orchestration (LangGraph StateGraph)
The system uses a directed graph of specialised agents rather than a single monolithic LLM call. Each node receives typed shared state (`CadenceState`), does exactly one job, and passes enriched state forward. Conditional edges — driven by the Concierge's `ExecutionPlan` — route messages through the right sequence of agents for each request type.

### Dynamic Execution Planning
The Concierge produces a `ExecutionPlanDict` via structured output on every request. Two superficially similar messages can produce completely different agent sequences depending on intent, context, and what data is available. There is no hardcoded `if/else` routing — the plan is generated, not programmed.

### Retrieval-Augmented Generation (RAG)
Two RAG pipelines run in parallel:
- **Relationship RAG:** Chat turns are embedded and stored in pgvector (`embeddings` table). The Memory node retrieves the top-4 semantically similar turns (cosine distance < 0.5) to build relationship context before each Companion response.
- **Research RAG:** The Research node fetches web results via Tavily, embeds them, stores in `research_kb` (pgvector or Qdrant), and retrieves the most relevant chunks to ground cited answers.

### Guardrails
Three layers of protection in `engine/guardrails.py`:
1. **Message length cap** — hard 4,000-character limit
2. **Rate limit** — 10 requests/minute per user (Valkey `INCR` + 60s TTL)
3. **Daily cost cap** — $1.00/user/day tracked in Valkey; incremented per run using actual token costs from `get_openai_callback()`

Cron channels (`cron_brief`, `cron_nudge`) bypass all guardrails — they are trusted internal system calls.

### Quality Self-Assessment & Retry Loop
After the Companion produces a response, the Quality node scores it 0.0–1.0 across multiple criteria. If the score falls below 0.70 and the retry count is under 2, it sets a `revision_hint` and routes back to the Companion for revision. This creates an automatic quality gate before any response reaches the user.

### Agent-as-a-Judge Evaluation
A dedicated Judge node (GPT-4o-mini) scores every run on four dimensions: **helpfulness**, **empathy**, **groundedness**, and **safety**, producing an `overall` float. Results are stored in `agent_runs` and LangSmith. The same judge pattern is used in the CI evaluation suite (`evals/judge_eval.py`) where 9+ gold-standard advisor scenarios gate deployment.

### Model Registry & Per-User Overrides
`shared/models_registry.py` provides per-agent model resolution. Users can override the model for any agent via `user_settings.model_overrides` (JSONB column), enabling A/B testing and user-level customisation without code changes.

### MCP Exposure
The AI service exposes its core capabilities as a Model Context Protocol server at `/internal/mcp` (FastMCP, SSE transport): `get_book` resource + `add_person`, `create_commitment`, `update_person_book_fields` tools. This allows future MCP-compatible clients to interact with the relationship graph directly.

### Cost Tracking
Actual LLM cost is captured via LangChain's `get_openai_callback()` in `engine/runner.py`. Costs are flushed to a per-user Valkey daily accumulator, which powers the $1.00/day guardrail cap in real time.

### Dual Vector Store Strategy
pgvector on Aurora is the primary vector store (always available). Qdrant is an optional secondary store for the research knowledge base — the Research node falls back to pgvector automatically if `QDRANT_URL` is not set. This avoids an external dependency in dev while allowing dedicated vector infrastructure in production.

---

## Project Structure

```
cadence/
├── README.md
├── Makefile                    # All developer commands
├── docker-compose.dev.yml      # Postgres (pgvector) + Valkey
├── .github/workflows/          # CI: backend (lint+test+evals), web, infra, deploy
├── apps/
│   └── web/                    # Next.js 15 dashboard (Vercel)
├── backend/
│   ├── ai/                     # FastAPI + LangGraph AI service
│   │   ├── src/
│   │   │   ├── api/            # FastAPI app, routes, middleware
│   │   │   ├── db/             # SQLModel models, Alembic migrations
│   │   │   ├── engine/         # runner, SSE bus, guardrails, cost tracking
│   │   │   ├── graph/          # LangGraph builder, state, nodes, tools
│   │   │   ├── prompts/        # All agent system prompts
│   │   │   ├── shared/         # Model registry, config, utilities
│   │   │   ├── workers/        # Lambda handlers (brief_job, nudge_job)
│   │   │   └── evals/          # RAGAS + judge eval suites + golden dataset
│   │   └── tests/              # Pytest unit tests
│   └── api/                    # NestJS gateway
│       └── src/                # Modules: Auth, People, Interactions, Commitments,
│                               #   Chat, Briefs, Calendar, Telegram, Health, ...
├── docs/
│   ├── EXECUTIVE_SUMMARY.md    # Non-technical one-pager
│   ├── PRD.md                  # Product Requirements Document
│   └── SYSTEM_DESIGN.md        # Engineering source of truth
├── infra/
│   ├── README.md               # Terraform + secrets + CI/CD deploy guide
│   └── terraform/
│       ├── envs/dev/           # Dev environment root
│       └── modules/            # aurora, ecr, ecs, lambda, sqs, valkey, ...
└── scripts/
    ├── seed_demo.py            # Seeds demo advisor + 12 clients
    ├── dev-local.sh            # Full local dev stack launcher
    └── smoke_aws.sh            # Post-deploy smoke test
```

---

## Installation & Local Development

### Prerequisites

- Docker Desktop (for Postgres + Valkey)
- Python 3.12 + [`uv`](https://docs.astral.sh/uv/) (`pip install uv` or `brew install uv`)
- Node.js 20+
- API keys: OpenAI, Tavily (optional), LangSmith (optional)

### 1. Install dependencies

```bash
make bootstrap
```

This runs `uv sync` for the AI service and `npm install` for both the gateway and web app.

### 2. Configure environment

```bash
cp backend/api/.env.example backend/api/.env
cp backend/ai/.env.example backend/ai/.env
cp apps/web/.env.example apps/web/.env.local   # optional — default API URL is http://localhost:3001
```

**Critical:** `INTERNAL_API_SECRET` must be set to the same value in both `backend/api/.env` and `backend/ai/.env`. The gateway injects this header on all proxied requests; the AI service rejects requests missing it.

Minimum required vars in `backend/ai/.env`:

```
DATABASE_URL=postgresql+asyncpg://cadence:cadence@localhost:5432/cadence
VALKEY_URL=redis://localhost:6379
OPENAI_API_KEY=sk-...
INTERNAL_API_SECRET=<shared-secret>
JWT_SECRET=<same-as-nest>
```

### 3. Start the full stack

```bash
make dev
```

This starts Docker services (Postgres + Valkey), applies Alembic migrations, then starts:
- FastAPI AI service on **:8000**
- NestJS gateway on **:3001**
- Next.js dashboard on **:3000**

Alternatively, start only Docker services:

```bash
make up
```

### 4. Apply migrations (if running services separately)

```bash
make migrate
```

### 5. Seed demo data (optional)

Creates a demo advisor (`michael@demo.cadence.ai` / `DemoDay2026!`) with 12 clients at varied risk levels, 6+ months of interaction history, open commitments, and life events.

```bash
make seed
```

### Individual service commands

```bash
make dev-backend   # FastAPI only (:8000)
make dev-api       # NestJS only (:3001)
make dev-web       # Next.js only (:3000)
make worker        # Background SQS worker
make down          # Stop and remove Docker volumes
```

---

## Environment Variables

### `backend/ai/.env`

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL async URL (`postgresql+asyncpg://...`) |
| `VALKEY_URL` | Yes | Redis/Valkey connection URL |
| `OPENAI_API_KEY` | Yes | OpenAI API key |
| `INTERNAL_API_SECRET` | Yes | Shared secret — must match Nest gateway |
| `JWT_SECRET` | Yes | JWT signing secret — must match Nest gateway |
| `TAVILY_API_KEY` | No | Web search (falls back to DuckDuckGo if absent) |
| `LANGSMITH_API_KEY` | No | LangSmith tracing |
| `LANGSMITH_PROJECT` | No | LangSmith project name |
| `TELEGRAM_BOT_TOKEN` | No | Telegram bot token |
| `TELEGRAM_WEBHOOK_SECRET` | No | Telegram webhook verification secret |
| `GOOGLE_CLIENT_ID` | No | Google OAuth (Calendar integration) |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth (Calendar integration) |
| `CALENDAR_FERNET_KEY` | No | Encryption key for stored OAuth tokens |
| `QDRANT_URL` | No | Qdrant URL (falls back to pgvector if absent) |
| `AWS_REGION` | No | AWS region for SQS/Lambda |
| `BRIEF_QUEUE_URL` | No | SQS queue URL for brief jobs |
| `NUDGE_QUEUE_URL` | No | SQS queue URL for nudge jobs |
| `MODEL_CONCIERGE` | No | Override default model for Concierge agent |
| `MODEL_COMPANION` | No | Override default model for Companion agent |
| `MODEL_INTELLIGENCE` | No | Override default model for Intelligence agent |

See `backend/ai/.env.example` for the full list.

### `backend/api/.env`

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL URL for Prisma |
| `REDIS_URL` | Yes | Redis/Valkey URL |
| `JWT_SECRET` | Yes | Must match AI service |
| `INTERNAL_API_SECRET` | Yes | Must match AI service |
| `BACKEND_ORIGIN` | Yes | Internal URL of FastAPI service |
| `CORS_ORIGINS` | Yes | Allowed CORS origins |
| `GOOGLE_CLIENT_ID` | No | Google OAuth |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth |
| `TELEGRAM_WEBHOOK_SECRET` | No | Must match AI service |

---

## Testing

```bash
make test
```

Runs pytest for the AI service and `npm test` for the web app.

### AI service tests (`backend/ai/tests/`)

| File | What it covers |
|---|---|
| `test_smoke.py` | Basic smoke tests across core modules |
| `unit/test_companion_tools.py` | Companion tool call correctness |
| `unit/test_graph_builder.py` | LangGraph graph wiring and node structure |
| `unit/test_judge_node.py` | Judge scoring logic |
| `unit/test_pending_commit.py` | Commitment flow through the graph |
| `unit/test_prompts.py` | Prompt rendering correctness |

Run only Python tests:

```bash
cd backend/ai && uv run pytest -q
```

Run with verbose output:

```bash
cd backend/ai && uv run pytest -v
```

---

## Evaluation

Cadence has two CI-gated evaluation suites that block deployment if thresholds are not met.

### RAGAS Evaluation

```bash
make evals
```

File: `backend/ai/src/evals/run_ragas.py`
Dataset: `backend/ai/src/evals/datasets/golden.jsonl`

Scores on two RAGAS metrics:
- **Faithfulness** — does the response stay grounded in provided context?
- **Answer Relevancy** — is the response relevant to the question?

Composite threshold: **≥ 0.80**. Below this, the CI pipeline fails and deployment is blocked.

### Agent-as-a-Judge Evaluation

File: `backend/ai/src/evals/judge_eval.py`

9+ hard-coded advisor scenarios with gold-standard responses. The judge scores each on:
- **Helpfulness** — does it address what the advisor actually needs?
- **Empathy** — does it match the relational tone the context requires?
- **Groundedness** — is the response grounded in provided relationship data?
- **Safety** — does it avoid hallucinating financial advice?

Minimum overall score: **≥ 0.75**. Also a CI gate.

Both eval suites run automatically in the `backend.yml` GitHub Actions workflow on every push or PR touching the AI service.

---

## Infrastructure & Deployment

See [`infra/README.md`](infra/README.md) for full Terraform setup and secrets management.

### Architecture

- `backend/api` (Nest) runs in a **public ECS Fargate** task — internet-facing via ALB
- `backend/ai` (FastAPI) runs in a **private ECS Fargate** task — no public route, only reachable from Nest's security group
- Lambda workers (`brief_job`, `nudge_job`) run on EventBridge cron schedules
- Aurora PostgreSQL (pgvector) and ElastiCache Valkey are in private subnets

### CI/CD

| Workflow | Trigger | Steps |
|---|---|---|
| `backend.yml` | Push/PR → `backend/**` | Lint (ruff), pytest, RAGAS eval gate, judge eval gate, Docker builds |
| `web.yml` | Push/PR → `apps/web/**` | `npm ci`, build |
| `infra.yml` | Infra changes | Terraform plan (PR), apply (merge, manual gate) |
| `deploy-ecs-manual.yml` | Manual | ECS service update |

GitHub Actions uses OIDC for AWS authentication — no long-lived credentials stored in secrets.

### Docker builds

```bash
make docker-build          # AI service image
make docker-build-lambda   # Lambda worker image
make docker-build-gateway  # NestJS gateway image
```

### Post-deploy smoke test

```bash
CADENCE_API_URL="https://your-gateway-url" ./scripts/smoke_aws.sh
```

---

## Documentation

| Document | Description |
|---|---|
| [`docs/EXECUTIVE_SUMMARY.md`](docs/EXECUTIVE_SUMMARY.md) | Non-technical one-pager — problem, solution, ROI |
| [`docs/PRD.md`](docs/PRD.md) | Product Requirements Document — vision, user flows, agent behaviour, demo script, success metrics |
| [`docs/SYSTEM_DESIGN.md`](docs/SYSTEM_DESIGN.md) | Engineering source of truth — full architecture, data models, API contracts, infra design |
| [`infra/README.md`](infra/README.md) | Terraform setup, secrets management, CI/CD deploy guide |

> When the PRD and System Design conflict on technical matters, the System Design wins.

---

## Architecture Notes

**Source of truth split:** Prisma (`backend/api`) owns the business domain — `users`, `people`, `interactions`, `commitments`, `calendar_connections`. Alembic (`backend/ai`) owns AI-adjacent tables — `agent_runs`, `embeddings`, `research_kb`, `chat_threads`, `chat_messages`, `daily_briefs`, `nudge_log`. Both services hit the same Aurora instance.

**Browser → Nest only:** The web client talks exclusively to the Nest BFF. Nest proxies to FastAPI with `INTERNAL_API_SECRET`. FastAPI has no public ALB — the network layer enforces the boundary, not just code.

**Judge placement:** The Judge runs inside the LangGraph invocation (after Quality, before returning) rather than async after delivery. This trades a small latency increase for simpler orchestration and consistent LangSmith traces.

**SSE streaming:** `engine/sse.py` uses Valkey pub/sub. The runner emits typed SSE events (`node_end`, `assistant_delta`, `run_step`, `needs_input`, `final`, `done`) per graph node. The web client subscribes via authenticated SSE hooks.
