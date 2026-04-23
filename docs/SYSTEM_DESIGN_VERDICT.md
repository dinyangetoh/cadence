# Cadence — Production-Grade System Design Verdict

**Reviewer:** Senior AI Engineer / AWS Solutions Architect perspective  
**Date:** 2026-04-21  
**Codebase state:** Post-fix (after P0/P1 fixes applied)

---

## Decision 1 — Persistence: Postgres (pgvector) instead of Qdrant Cloud

**Score: 8/10**

The PRD specified Qdrant Cloud as a separate vector store. The implementation chose pgvector in Aurora instead.

**Tradeoffs:**

| | |
|---|---|
| Win | One fewer operational dependency. Aurora goes down = everything goes down anyway. Qdrant as a separate failure point adds complexity without benefit until tens of millions of vectors. |
| Win | Transactional consistency. Memory writes and relationship graph writes happen in the same ACID transaction. With Qdrant you'd have eventual consistency — a real correctness problem if the relationship record commits but the Qdrant write fails. |
| Win | Aurora Serverless v2 scales to zero. Qdrant Cloud has a minimum cost floor regardless of usage. |
| Loss | pgvector's HNSW index is slower than Qdrant's at >10M vectors. Irrelevant at current scale. |
| Loss | pgvector doesn't support namespace-level filtering as efficiently as Qdrant's payload filter on collection shards. The current `WHERE user_id = ?` workaround is correct but needs a composite index `(user_id, embedding)` with HNSW at scale. |

**Verdict:** Correct for production. Qdrant is a premature optimization here.

---

## Decision 2 — Orchestration: LangGraph StateGraph with typed `CadenceState`

**Score: 9/10**

Using LangGraph with a fully typed `TypedDict` state. Alternatives were pure function chains, a custom orchestrator, or CrewAI.

**Tradeoffs:**

| | |
|---|---|
| Win | `add_messages` reducer gives correct message accumulation across checkpoints without manual list management. |
| Win | `AsyncPostgresSaver` checkpointing means conversation state survives restarts — load-bearing for a production AI system. |
| Win | The graph is auditable. Every node transition is visible in LangSmith. Any step can be replayed. |
| Win | Conditional edges make routing logic explicit and testable. The routing function is pure — unit-testable without touching the LLM. |
| Loss | LangGraph's streaming API is non-obvious (`stream_mode=["updates","values"]` returning tuples). The current code handles this correctly but is brittle against LangGraph minor version changes. |
| Loss | `CadenceState` grows as a monolith. Every piece of data every agent might need lives in a single dict. At production scale this becomes an implicit global namespace. The correct pattern is subgraphs with scoped state — a v2 refactor. |

**Verdict:** Correct choice. The only real risk is LangGraph API stability as the library matures.

---

## Decision 3 — SSE over WebSockets for real-time streaming

**Score: 7/10**

Server-Sent Events (one-way server→client) rather than WebSockets (bidirectional).

**Tradeoffs:**

| | |
|---|---|
| Win | SSE is HTTP/1.1 compatible, passes through CloudFront and most proxies transparently. WebSockets require explicit ALB listener configuration and don't benefit from HTTP/2 multiplexing. |
| Win | Built-in `Last-Event-ID` reconnect semantics — correctly implemented. Rolling the same behaviour for WebSockets requires application-level sequence tracking. |
| Win | Stateless server: each `GET /chat/stream` is an independent HTTP request. Simpler to reason about auth, rate limiting, logging. |
| Loss | The in-process asyncio queue bus (`sse_bus.py`) doesn't survive multi-replica. The sticky-session fix addresses this operationally but it is an architectural kludge. The correct production answer is a Redis pub/sub channel per `run_id` — Valkey is already in the stack. |
| Loss | SSE has a browser connection limit (6 per origin in HTTP/1.1). CORS between the static CloudFront origin and the API origin adds latency on every reconnect. |
| Loss | One-way only. If you ever need the client to send mid-stream signals (cancel, pause, typing indicator), you need a separate POST endpoint. WebSockets handle this natively. |

**Verdict:** Correct for v1. When you move the SSE bus to Valkey pub/sub, this becomes a 9/10 decision.

---

## Decision 4 — Workers via SQS + EventBridge rather than in-process cron

**Score: 9/10**

Brief and nudge jobs are triggered by EventBridge → SQS → ECS worker process, not a `cron` inside the API container.

**Tradeoffs:**

| | |
|---|---|
| Win | Horizontal separation of concerns. Web service and worker service scale independently. A surge in chat requests doesn't starve scheduled jobs. |
| Win | SQS provides at-least-once delivery, dead-letter queues, and message visibility. The nudge job can fail and retry without re-invoking the LLM if the failure was upstream. |
| Win | EventBridge schedule is infrastructure-as-code. No `crontab`, no systemd timer, no k8s CronJob — all requiring separate management. |
| Win | The idempotency pattern (`NudgeLog` uniqueness + Valkey rate cap) is correct. SQS can deliver the same message twice; the system handles it gracefully. |
| Loss | The worker polls all three SQS queues in a tight loop. Fine at low volume but burns Valkey/SQS API calls. The correct pattern is a single long-poll loop with a 20-second wait, not a spin loop. |
| Loss | No visibility into worker queue depth from the web dashboard. An operations gap for production. |

**Verdict:** Architecturally sound. The polling pattern is the only thing to fix before production load.

---

## Decision 5 — JWT with short-lived access tokens + refresh tokens

**Score: 7/10**

15-minute access tokens, 7-day refresh tokens, stored client-side.

**Tradeoffs:**

| | |
|---|---|
| Win | Stateless API verification. Every request is independently verifiable without a DB lookup. Scales horizontally without session affinity. |
| Win | Short access token TTL limits blast radius of a leaked token. |
| Loss | The default `jwt_secret` is a hardcoded string in `settings.py`. Any deployment that forgets to override this ships with a known signing key — a genuine production security risk. |
| Loss | No token revocation mechanism. If a refresh token is compromised, you cannot invalidate it without rotating the secret key (which invalidates all users). A Valkey-backed revocation list keyed by `jti` is the standard fix. |
| Loss | Settings expose RS256 fields (`jwt_private_key_pem`, `jwt_public_key_pem`) but the implementation defaults to HS256. Dead config fields add confusion without value. |
| Loss | Access tokens are stored in `localStorage`. This is XSS-vulnerable. `httpOnly` cookies are safer — for a web app that owns the API origin, the cookie approach has no meaningful downside. |

**Verdict:** Functional for a capstone. Three specific issues (default secret, no revocation, localStorage) must be addressed before real-user production.

---

## Decision 6 — Single FastAPI monolith instead of NestJS + FastAPI split

**Score: 9/10**

The PRD specified a NestJS API service + FastAPI AI service as separate deployments. The implementation collapsed these into one FastAPI service.

**Tradeoffs:**

| | |
|---|---|
| Win | Fewer moving parts. One image, one deployment pipeline, one set of environment variables. The split added an internal network hop and required a shared auth mechanism between services. |
| Win | The LangGraph graph is passed by reference through `app.state.graph` — zero serialization overhead. In a split design, NestJS would call FastAPI over HTTP, adding latency and a new failure mode. |
| Win | Aurora connection pool is shared. Each service would have needed its own pool, potentially exhausting Aurora's connection limit. |
| Loss | Python is handling HTTP routing, auth, and LLM orchestration in the same process. Under heavy LLM load, API response latency for simple CRUD routes (`GET /people`) could degrade. |
| Loss | You lose the option to scale the AI worker tier independently from the HTTP API tier. The current ECS web/worker split partially compensates. |

**Verdict:** Correct simplification for this stage. When AI workload grows to warrant it, extracting the LangGraph stack into its own service is a clean refactor — the `agents/` module is already cleanly bounded.

---

## Decision 7 — Static Next.js export on S3/CloudFront instead of SSR

**Score: 8/10**

The web app uses `output: "export"` — fully static HTML/JS, no server-side rendering.

**Tradeoffs:**

| | |
|---|---|
| Win | Near-zero hosting cost. CloudFront CDN edge caching. No server to manage for the frontend. |
| Win | Deploy is a file sync — no ECS update, no container restart. The web UI can deploy in under 60 seconds. |
| Win | Total independence from the API deployment lifecycle. Frontend and backend can ship separately. |
| Loss | No server-side auth. `getAccessToken()` must run in the browser, meaning tokens live in `localStorage` (XSS risk) or require a Backend for Frontend to serve `httpOnly` cookies. Linked to Decision 5. |
| Loss | No server components or streaming SSR. For data-heavy pages like the relationship graph, the client-side fetch waterfall (load page → fetch people → fetch health scores) adds perceived latency. |
| Loss | `NEXT_PUBLIC_API_URL` is baked into the static bundle at build time. Changing the API URL requires a full rebuild and CDN invalidation — coupling between frontend and backend deploys. |

**Verdict:** Right choice for this product stage. The static export constraint is not a limitation until you need personalised SSR.

---

## Decision 8 — Model routing through `ModelRegistry` with per-user overrides

**Score: 9/10**

Every agent resolves its model through `ModelRegistry.get(agent, user_id, overrides)`. Users can override models via the Settings UI, stored in `UserSettings.model_overrides` as JSONB.

**Tradeoffs:**

| | |
|---|---|
| Win | Zero code change to swap models. You can switch the companion from `gpt-4.1` to Claude Sonnet by setting an env var or a user override. Essential — model deprecations happen on short notice. |
| Win | Per-user overrides enable A/B testing at the user level without a separate experimentation platform. |
| Win | The registry falls through to `default_model` if no override is set. Fail-safe, not fail-open. |
| Loss | `default_model` is `openai/gpt-4.1-mini` for all agents, but the PRD specifies `gpt-4.1` for the Companion. The individual model env vars (`MODEL_COMPANION`, etc.) are empty strings in the default config. The companion runs on the same model as quality, nudge, and memory — contrary to PRD intent. The registry logic is sound; the config defaults are wrong. |
| Loss | No model fallback on rate-limit or quota errors. If the configured model is unavailable, the graph fails entirely. A fallback chain (primary → secondary) is the production pattern. |

**Verdict:** Excellent architectural pattern. Fix the default companion model value and add a fallback chain.

---

## Decision 9 — Quality gate: LLM-as-judge with self-revision

**Score: 6/10**

`quality_node` asks a model to score the previous response, then revises it once if below threshold 7/10.

**Tradeoffs:**

| | |
|---|---|
| Win | Demonstrates a reflexion / self-improvement loop in the LangSmith trace — visually compelling. |
| Win | The threshold + one-revision cap is pragmatic. Unbounded revision loops are a common mistake; this avoids them. |
| Loss | The judge is the same model family as the generator. High correlation between generation quality and scoring — a bad response is likely scored leniently by the same model. This is the fundamental circularity problem with LLM-as-judge using the same model. |
| Loss | The judge prompt scores four orthogonal dimensions (warmth, specificity, grounding, brevity) with a single number. A low brevity score and a low warmth score look identical to the revision hint. The revision can't target the right dimension. |
| Loss | After revision, the score is `min(10.0, score + 1.0)` hardcoded — synthetic, not re-evaluated. A response could be revised to be worse and the score would still report +1. |
| Loss | The quality node runs on `cron_nudge` but nudge revisions add latency to a cron job with no SLA. |

**Verdict:** Acceptable for demo. For production, use a separate evaluator model or a structured rubric with per-dimension scores. The core pattern (score → revise → gate) is architecturally correct.

---

## Decision 10 — Infrastructure: Terraform + GitHub OIDC + ECS Fargate vs App Runner

**Score: 8/10**

The PRD specified AWS App Runner. The implementation uses ECS Fargate + ALB + Terraform modules.

**Tradeoffs:**

| | |
|---|---|
| Win | ECS Fargate gives VPC placement, required for Aurora (private subnet) and Valkey (private subnet). App Runner has limited VPC connector support and adds latency vs ECS-native VPC routing. |
| Win | GitHub OIDC (no long-lived IAM keys) is production best practice. |
| Win | EventBridge + SQS worker pattern is not available in App Runner's model. ECS gives the web/worker split cleanly. |
| Loss | ECS Fargate is significantly more Terraform surface area than App Runner. Task definitions, target groups, listeners, IAM roles, and security groups are all manual — more places for misconfiguration. |
| Loss | Secrets Manager migration (A14) is incomplete. ECS task definitions currently embed secrets as plaintext env vars in Terraform locals. Anyone with access to Terraform state reads all API keys. |
| Loss | No HTTPS listener. The ALB only serves HTTP on port 80. Production requires HTTPS with an ACM certificate. Telegram webhook is a hard HTTPS requirement — this blocks Telegram integration entirely in production. |

**Verdict:** Architecturally superior to App Runner for this use case. Secrets Manager gap and missing HTTPS listener are the two blocking issues for real production.

---

## Overall Production Readiness

| Dimension | Score | Note |
|---|---|---|
| Persistence design | 8/10 | pgvector correct; needs composite HNSW index for scale |
| Agent orchestration | 9/10 | LangGraph + typed state is solid |
| Real-time streaming | 7/10 | In-process SSE works with sticky sessions; Valkey pub/sub is the production path |
| Async job architecture | 9/10 | SQS + EventBridge is correct; fix the polling pattern |
| Auth & security | 6/10 | JWT structure OK; default secret, no revocation, localStorage, no HTTPS |
| Service design | 9/10 | Right to collapse NestJS+FastAPI; clean module boundary for future split |
| Frontend architecture | 8/10 | Static export is right; localStorage token is the gap |
| Model routing | 9/10 | Registry pattern is excellent; fix default companion model |
| Quality loop | 6/10 | Pattern correct; circular judge and synthetic score are the problems |
| Infrastructure | 7/10 | Terraform + OIDC correct; Secrets Manager + HTTPS are blocking |
| **Overall** | **7.8 / 10** | Solid production foundation; 3 security gaps block real deployment |

---

## The Three Production Blockers

In priority order — these must be resolved before carrying real user traffic:

### 1. Secrets Manager (Critical)
API keys are embedded as plaintext in Terraform `locals`. Anyone with read access to Terraform state (S3 backend, CI logs) reads every secret. Migrate all sensitive values to AWS Secrets Manager and reference them in the ECS task definition via `secrets:` rather than `environment:`.

### 2. HTTPS on ALB (Critical)
The ALB only has an HTTP listener. Telegram requires HTTPS for its webhook endpoint — this is a hard API requirement, not a best practice. Add an ACM certificate, an HTTPS listener on port 443, and an HTTP→HTTPS redirect rule. Without this, Telegram integration cannot be registered in production.

### 3. JWT storage in localStorage (High)
Access tokens in `localStorage` are readable by any JavaScript on the page — one XSS vulnerability away from full account takeover. Move to `httpOnly` `Secure` cookies with a `/auth/refresh` endpoint that issues tokens server-side. Since the app already owns the API origin, this is a straightforward change with no architectural cost.

---

## What Is Already Production-Quality (Do Not Change)

- `CadenceState` TypedDict with `add_messages` — correct LangGraph pattern
- `NudgeLog` uniqueness constraint + Valkey rate-cap dual idempotency
- `DailyBrief` uniqueness per `(user_id, day)`
- ULID for run IDs — sortable, collision-resistant
- Idempotency key on `POST /chat/messages`
- `Last-Event-ID` reconnect in SSE — correct spec implementation
- EventBridge → SQS → ECS worker chain
- GitHub OIDC (no long-lived keys)
- Aurora Serverless v2 — scales to zero, right cost profile
- `AsyncPostgresSaver` with `MemorySaver` fallback
- `ModelRegistry` with per-user overrides via JSONB
- Structured output on Concierge with JSON fallback
- `@lru_cache` on `get_settings()` — singleton settings
- Per-user `ResearchKb` isolation via `user_id` FK

---

*Verdict written post-review and post-fix. Scores reflect the system after P0/P1 fixes were applied.*
