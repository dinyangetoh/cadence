# Cadence — execution checklist

**Strategy:** Ship **Sprint 0 (Terraform + CI + Docker + ECS)** first so every later sprint has a real deploy target. In parallel, you can implement **Sprint 1 backend/web** against `docker-compose.dev.yml` and only switch API URLs when ALB is live.

**Repo layout:** `backend/api` (Nest gateway), `backend/ai` (FastAPI + agents), `apps/web` (Next.js).

- Python packages live under [`backend/ai/src/`](../backend/ai/src/) — e.g. [`api/main.py`](../backend/ai/src/api/main.py), [`api/routes/`](../backend/ai/src/api/routes/), [`api/middlewares/`](../backend/ai/src/api/middlewares/), [`prompts/`](../backend/ai/src/prompts/), [`graph/builder.py`](../backend/ai/src/graph/builder.py), [`engine/runner.py`](../backend/ai/src/engine/runner.py), [`db/`](../backend/ai/src/db/), [`shared/`](../backend/ai/src/shared/).
- App entry: `uvicorn api.main:app`. Worker entry: `python -m workers.runner`.

---

## Phase A — Sprint 0 (blocking for prod demo)

| # | Done | Task | Where / notes |
|---|:----:|------|----------------|
| A1 | ☑ | Default VPC data sources + Aurora Serverless v2 (pgvector) + SGs | [`infra/terraform/modules/aurora/`](../infra/terraform/modules/aurora/), [`envs/dev/`](../infra/terraform/envs/dev/) — run `terraform apply`; enable `vector` extension on DB post-apply |
| A2 | ☑ | Valkey cluster (plan: 1 shard + 1 replica, `cache.t4g.micro`) | [`infra/terraform/modules/valkey/`](../infra/terraform/modules/valkey/) |
| A3 | ☑ | ECR + ECS cluster + two services: `backend-web` (ALB), `backend-worker` | [`infra/terraform/modules/ecs/`](../infra/terraform/modules/ecs/) — web: `uvicorn`; worker: `python -m workers.runner` |
| A4 | ☑ | ALB → `backend-web` target group, health `/health` | [`modules/ecs`](../infra/terraform/modules/ecs/main.tf) target group `/health` |
| A5 | ☑ | S3 + CloudFront (OAC) for static `web/out` | [`infra/terraform/modules/s3-cdn/`](../infra/terraform/modules/s3-cdn/) |
| A6 | ☑ | SQS: `brief-scan`, `nudge-scan`, `interaction-ingest` + DLQs | [`infra/terraform/modules/sqs/`](../infra/terraform/modules/sqs/) |
| A7 | ☑ | EventBridge Scheduler → SQS (cron payloads per plan) | [`infra/terraform/modules/event-schedulers/`](../infra/terraform/modules/event-schedulers/) |
| A8 | ☑ | GitHub OIDC IAM for deploy (no long-lived keys) | [`infra/terraform/modules/iam-oidc/`](../infra/terraform/modules/iam-oidc/) — set `github_org` in `tfvars` to create role; output `github_actions_role_arn` |
| A9 | ☑ | CloudWatch / log groups / alarms (minimal) | [`infra/terraform/modules/observability/`](../infra/terraform/modules/observability/) |
| A10 | ☑ | Backend **Dockerfile** + `.dockerignore` | [`backend/ai/Dockerfile`](../backend/ai/Dockerfile), [`backend/ai/.dockerignore`](../backend/ai/.dockerignore); `make docker-build` |
| A11 | ☑ | CI: **`backend.yml`** — lint/test, build/push image, run migrate task, update ECS | [`.github/workflows/backend.yml`](../.github/workflows/backend.yml) — **push/ECS/migrate**: add OIDC + AWS steps when ready |
| A12 | ☑ | CI: **`web.yml`** — `npm ci`, `next build`, sync `out/` to S3, invalidate CF | [`.github/workflows/web.yml`](../.github/workflows/web.yml) — **S3/CF sync**: add when credentials exist |
| A13 | ☑ | CI: **`infra.yml`** — `terraform plan` on PR, apply on `main` | [`.github/workflows/infra.yml`](../.github/workflows/infra.yml) — extend with remote backend + `plan`/`apply` |
| A14 | ☐ | Secrets: task defs pull from Secrets Manager / SSM (document ARNs) | Documented in [`infra/README.md`](../infra/README.md); ECS still uses env from Terraform — **migrate to Secrets Manager** next |
| A15 | ☐ | Exit gate: HTTPS `/health` 200; worker logs show polling three queues; Valkey reachable from tasks | Manual smoke after first deploy + image push |

---

## Phase B — Sprint 1 (message loop + Inbox)

| # | Done | Task | Where / notes |
|---|:----:|------|----------------|
| B1 | ☑ | Telegram webhook route: verify secret token, `update_id` idempotency (Valkey) | [`api/routes/telegram.py`](../backend/ai/src/api/routes/telegram.py), [`api/main.py`](../backend/ai/src/api/main.py) |
| B2 | ☑ | Telegram send path + link users (`telegram_id` on [`db/models.py`](../backend/ai/src/db/models.py)) | [`shared/telegram_client.py`](../backend/ai/src/shared/telegram_client.py), webhook job |
| B3 | ☑ | **AsyncPostgresSaver**: wire LangGraph checkpointer (falls back to `MemorySaver` if DB down) | [`api/main.py`](../backend/ai/src/api/main.py) lifespan + [`shared/checkpoint_dsn.py`](../backend/ai/src/shared/checkpoint_dsn.py) |
| B4 | ☑ | LangSmith: env + trace metadata/tags (`channel`, correlation id) | [`shared/observability.py`](../backend/ai/src/shared/observability.py) `apply_langsmith_env`, [`engine/runner.py`](../backend/ai/src/engine/runner.py) `ainvoke` config |
| B5 | ☑ | Dev-only `POST /dev/agent/invoke` (404 when `env=production`) | [`api/routes/dev.py`](../backend/ai/src/api/routes/dev.py) |
| B6 | ☑ | Export **`openapi.json`** — commit or CI artifact; **`npm run codegen`** in [`apps/web/package.json`](../apps/web/package.json) | [`backend/ai/openapi.json`](../backend/ai/openapi.json), [`tools/dump_openapi.py`](../backend/ai/src/tools/dump_openapi.py), [`apps/web/src/lib/api-types.ts`](../apps/web/src/lib/api-types.ts) |
| B7 | ☑ | Web: login/signup pages calling `/auth/*` | `web/app/(auth)/login`, `signup` |
| B8 | ☑ | Web: Inbox — create thread, post message, **EventSource** to `/chat/stream?run_id=` | [`web/app/inbox/page.tsx`](../apps/web/app/inbox/page.tsx) |
| B9 | ☑ | Web env: `NEXT_PUBLIC_API_URL` for static export fetches | [`web/.env.example`](../apps/web/.env.example) |
| B10 | ☐ | Exit gate: Telegram round-trip + Inbox SSE + same trace in LangSmith (`web` vs `telegram`) | Manual |

---

## Phase C — Sprint 2 (memory + graph)

| # | Done | Task | Where / notes |
|---|:----:|------|----------------|
| C1 | ☑ | Memory node: embed + write [`EmbeddingRow`](../backend/ai/src/db/models.py), person upsert | [`graph/nodes/memory.py`](../backend/ai/src/graph/nodes/memory.py), [`db/repos/people.py`](../backend/ai/src/db/repos/people.py) |
| C2 | ☑ | REST `/people`, `/interactions` + Alembic `0002_*` | [`api/routes/people.py`](../backend/ai/src/api/routes/people.py), [`api/routes/interactions.py`](../backend/ai/src/api/routes/interactions.py), [`alembic/versions/0002_*`](../backend/ai/alembic/versions/0002_indexes_embeddings_interactions.py) |
| C3 | ☑ | Web: People / relationship list + health badges | [`web/app/people/page.tsx`](../apps/web/app/people/page.tsx) |
| C4 | ☑ | Concierge: `contextNeeded` + `reasoning` via structured output | [`graph/nodes/concierge.py`](../backend/ai/src/graph/nodes/concierge.py) (`ConciergePlanOut`) |

---

## Phase D — Sprint 3 (brief + intelligence)

| # | Done | Task | Where / notes |
|---|:----:|------|----------------|
| D1 | ☑ | Worker: consume `brief-scan`, list users, invoke graph `channel=cron_brief` | [`workers/runner.py`](../backend/ai/src/workers/runner.py), [`workers/brief_job.py`](../backend/ai/src/workers/brief_job.py) |
| D2 | ☑ | Intelligence node: overdue scan + commitments + calendar snapshot | [`graph/nodes/intelligence.py`](../backend/ai/src/graph/nodes/intelligence.py) |
| D3 | ☑ | Google Calendar OAuth + encrypted refresh token (Fernet via `calendar_fernet_key`; use KMS-wrapped key in prod) | [`api/routes/calendar.py`](../backend/ai/src/api/routes/calendar.py), [`shared/google_calendar.py`](../backend/ai/src/shared/google_calendar.py), [`shared/calendar_tokens.py`](../backend/ai/src/shared/calendar_tokens.py) |
| D4 | ☑ | Web: commitments + calendar connect + brief card | [`web/app/commitments/page.tsx`](../apps/web/app/commitments/page.tsx), [`api/routes/commitments.py`](../backend/ai/src/api/routes/commitments.py), [`api/routes/briefs.py`](../backend/ai/src/api/routes/briefs.py) |

---

## Phase E — Sprint 4 (research + RAGAS)

| # | Done | Task | Where / notes |
|---|:----:|------|----------------|
| E1 | ☑ | Research: web search (Tavily or DuckDuckGo) + ingest `research_kb` + vector RAG + citations + `research_summary` | [`graph/nodes/research.py`](../backend/ai/src/graph/nodes/research.py), [`shared/web_search.py`](../backend/ai/src/shared/web_search.py) |
| E2 | ☑ | Companion ↔ Research: `research_triage` after memory + conditional to research; companion consumes `research_summary` | [`graph/builder.py`](../backend/ai/src/graph/builder.py), [`graph/nodes/research_triage.py`](../backend/ai/src/graph/nodes/research_triage.py), [`graph/nodes/companion.py`](../backend/ai/src/graph/nodes/companion.py) |
| E3 | ☑ | RAGAS golden set + [`evals/run_ragas.py`](../backend/ai/src/evals/run_ragas.py); CI gate when `OPENAI_API_KEY` secret is set | [`evals/datasets/golden.jsonl`](../backend/ai/src/evals/datasets/golden.jsonl), [`.github/workflows/backend.yml`](../.github/workflows/backend.yml) |

---

## Phase F — Sprint 5 (nudge + quality)

| # | Done | Task | Where / notes |
|---|:----:|------|----------------|
| F1 | ☑ | Worker: `nudge-scan` → `cron_nudge` graph + `AgentRun` | [`workers/runner.py`](../backend/ai/src/workers/runner.py), [`workers/nudge_job.py`](../backend/ai/src/workers/nudge_job.py) |
| F2 | ☑ | Nudge caps: Valkey `nudge_sent:{user}:{day}` (max 2) + `nudge_log` idempotency (`cron_nudge` / day) + savepoint on insert | [`graph/nodes/nudge.py`](../backend/ai/src/graph/nodes/nudge.py) |
| F3 | ☑ | Quality: score &lt; 7 → one revision for all channels **except** `cron_brief` (includes `cron_nudge`, web, telegram) | [`graph/nodes/quality.py`](../backend/ai/src/graph/nodes/quality.py) |

---

## Phase G — Sprint 6 (demo polish)

| # | Done | Task | Where / notes |
|---|:----:|------|----------------|
| G1 | ☑ | Inbox trace panel (plan + timeline + cost + LangSmith link) | [`web/src/components/chat/TracePanel.tsx`](../apps/web/src/components/chat/TracePanel.tsx), SSE in [`engine/sse.py`](../backend/ai/src/engine/sse.py) / [`engine/runner.py`](../backend/ai/src/engine/runner.py) |
| G2 | ☑ | SSE: reconnect / `Last-Event-ID` | [`web/src/lib/useEventStream.ts`](../apps/web/src/lib/useEventStream.ts), [`api/routes/chat.py`](../backend/ai/src/api/routes/chat.py) `GET /chat/stream` |
| G3 | ☑ | Settings UI: `model_overrides` → API | [`web/app/settings/page.tsx`](../apps/web/app/settings/page.tsx), [`api/routes/settings.py`](../backend/ai/src/api/routes/settings.py) |
| G4 | ☑ | **`scripts/seed_demo.py`** | [`scripts/seed_demo.py`](../scripts/seed_demo.py) |
| G5 | ☑ | **`README.md`** (root), **`docs/EXECUTIVE_SUMMARY.md`** | [`README.md`](../README.md), [`EXECUTIVE_SUMMARY.md`](EXECUTIVE_SUMMARY.md) |

---

## Dependency flow

```mermaid
flowchart LR
  A[Phase A Sprint0] --> B[Phase B Sprint1]
  B --> C[Phase C Sprint2]
  C --> D[Phase D Sprint3]
  D --> E[Phase E Sprint4]
  E --> F[Phase F Sprint5]
  F --> G[Phase G Sprint6]
```

**Parallel track:** B1–B5 can start on localhost before A15 is green; B8–B10 need a public API URL (or tunnel) for Telegram webhook and real CF static hosting.

---

## Quick reference — commands

- Backend dev: `make dev-backend` (from repo root [`Makefile`](../Makefile)).
- Web dev: `make dev-web`.
- Migrations: `make migrate` (includes `0003_daily_briefs` for cron brief storage).
- Worker: `make worker` — `SQS_BRIEF_SCAN_URL` / `SQS_NUDGE_SCAN_URL` + AWS creds or IAM role; optional `user_id` in message body to target one user.
- Evals: `cd backend/ai && uv run --extra evals python -m evals.run_ragas` (optional `TAVILY_API_KEY` for research; DuckDuckGo works without it).
- OpenAPI dump: `cd backend/ai && uv run --extra dev python -m tools.dump_openapi` (then `cd apps/web && npm run codegen`).
