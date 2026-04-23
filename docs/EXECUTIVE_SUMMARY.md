# Cadence — executive summary

**What it is:** A product-shaped demo of a personal CRM with an LLM concierge, durable chat threads, vector memory over people/interactions, daily briefs, optional Google Calendar, web research + RAG, quality revision, and capped proactive nudges.

## System sketch

```mermaid
flowchart TB
  subgraph clients [Clients]
    Web[Next.js static web]
    TG[Telegram]
  end
  subgraph api [API ECS]
    FastAPI[FastAPI + LangGraph]
  end
  subgraph data [Data]
    PG[(Postgres pgvector)]
    Valkey[(Valkey)]
  end
  subgraph async [Async]
    SQS[SQS queues]
    Worker[ECS worker]
  end
  Web --> FastAPI
  TG --> FastAPI
  FastAPI --> PG
  FastAPI --> Valkey
  Worker --> SQS
  Worker --> FastAPI
  Worker --> PG
```

## Demo rehearsal checklist

1. **Health:** `GET /health` on deployed API returns 200.
2. **Auth:** Sign up / log in on web; session persists across Inbox and Settings.
3. **Inbox:** New thread → send message → SSE trace shows node timeline, cost/quality, LangSmith link when configured.
4. **Settings:** Save per-agent `model_overrides`; next run respects overrides (or clears when field emptied).
5. **People:** List shows health badges; memory updates after chat that mentions people.
6. **Brief / commitments:** Brief card and commitments visible when worker + cron paths are configured.
7. **Telegram (if enabled):** Inbound message creates/continues thread; trace channel matches web in LangSmith.

Operational detail and sprint status: [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md).
