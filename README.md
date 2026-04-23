# Cadence

Relationship intelligence stack: FastAPI + LangGraph (`backend/ai`), Nest gateway (`backend/api`), Next.js (`apps/web`).

## Local development

```bash
make bootstrap
./scripts/dev-local.sh
```

Configure `backend/ai` and `apps/web` environment files. Dependencies: Postgres + Valkey via `docker-compose.dev.yml` (the script starts these automatically).

## Architecture note (design §16)

The **source of truth** for `users`, `people`, `commitments`, and related tables is **`backend/ai`** with **SQLModel + Alembic**. The Nest service is a **gateway/proxy** to FastAPI for deployments that expose a single public backend; it does not own the schema today. A future split with Prisma + Nest-owned migrations would be a separate epic.

## Judge placement (PRD vs latency)

The **agent-as-judge** step runs **inside the LangGraph** run so traces, SSE `final`, and `AgentRun` stay consistent in one invocation. The PRD’s “after delivery” framing is approximated as **after quality / before returning the response**; this trades a bit of latency for simpler orchestration and observability.

## Infra secrets

ECS task definitions support injecting sensitive env vars from **AWS Secrets Manager** via the Terraform `ecs` module (`ai_task_secret_arns`, `gateway_task_secret_arns`). See [`infra/README.md`](infra/README.md).
