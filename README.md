# Cadence

Relationship intelligence stack: **Nest** public API + Prisma (`backend/api`), **FastAPI** + LangGraph for `/internal/*`, graph, and SSE (`backend/ai`), **Next.js** (`apps/web`).

## Local development

```bash
make bootstrap
cp backend/api/.env.example backend/api/.env
cp backend/ai/.env.example backend/ai/.env
# Set INTERNAL_API_SECRET to the same value in both .env files. Fill API keys in backend/ai/.env as needed.

make dev
```

`make dev` runs Postgres and Valkey via Docker, applies Alembic migrations, then starts FastAPI (:8000), the worker, Nest (:3001), and the web app (:3000). Use **`make up`** if you only want Docker services without app processes.

Configure `apps/web` optionally: copy `apps/web/.env.example` to `.env.local` if you need a non-default `NEXT_PUBLIC_API_URL` (default is `http://localhost:3001`).

## Architecture note (design §16)

The **source of truth** for `users`, `people`, `commitments`, and related domain tables is **`backend/api`** (Prisma + Nest). **`backend/ai`** holds Alembic migrations for AI-adjacent tables LangGraph needs; it does not own the Prisma schema. The browser talks only to Nest; Nest calls FastAI with `INTERNAL_API_SECRET`.

## Judge placement (PRD vs latency)

The **agent-as-judge** step runs **inside the LangGraph** run so traces, SSE `final`, and `AgentRun` stay consistent in one invocation. The PRD’s “after delivery” framing is approximated as **after quality / before returning the response**; this trades a bit of latency for simpler orchestration and observability.

## Infra secrets

ECS task definitions support injecting sensitive env vars from **AWS Secrets Manager** via the Terraform `ecs` module (`ai_task_secret_arns`, `gateway_task_secret_arns`). See [`infra/README.md`](infra/README.md).
