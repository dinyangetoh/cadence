# SocialOrbit — Sprint Plan to Demo Day
**Owner:** David Inyang-Etoh · **Goal:** Working demo in production before demo day

---

## Guiding Principles

- **Demo day is the deadline.** Everything is prioritised against "does this make the demo better?"
- **Working beats complete.** A clean demo of 5 features beats a broken demo of 10.
- **Production from day one.** No localhost demos. AWS App Runner live by end of Week 1.
- **LangSmith traces must be visible.** Every agent step observable — this is a capstone requirement.
- **Scope is locked.** Any new idea goes to P2. No exceptions during the sprint.

---

## Repository Setup (Day 0 — Before Sprint 1 Begins)

- [ ] Create GitHub repo: `socialorbit` (monorepo)
- [ ] Scaffold `apps/api` — NestJS
- [ ] Scaffold `apps/ai` — FastAPI
- [ ] Scaffold `apps/app` — Next.js
- [ ] Create `packages/types` — shared TypeScript types
- [ ] Create `infra/terraform` — AWS IaC skeleton
- [ ] Set up `.github/workflows` — path-filtered CI/CD (api, ai, app)
- [ ] Create LangSmith project: `socialorbit`
- [ ] Register Telegram bot via BotFather — save token
- [ ] Set up Neon Postgres — save connection string
- [ ] Set up Qdrant Cloud — save API key and URL
- [ ] Set up Upstash Redis — save URL
- [ ] Configure all secrets in GitHub Actions

---

## Sprint 1 — Foundation (Days 1-3)
**Goal:** Message goes in. Agent responds. Trace visible in LangSmith.

### socialorbit-api (NestJS)
- [ ] Telegram webhook endpoint — receive and validate messages
- [ ] POST `/telegram/webhook` → parse message → forward to AI service
- [ ] Auth skeleton — JWT, user lookup or create on first message
- [ ] Basic user model in Postgres — userId, telegramId, createdAt
- [ ] Health check endpoint — `/health`
- [ ] Environment config — all secrets via env vars

### socialorbit-ai (FastAPI)
- [ ] LangGraph `OrbitState` definition:
  ```python
  class OrbitState(TypedDict):
      messages: list
      user_id: str
      execution_plan: dict
      relationship_context: dict
      response: str
      agent_trace: list
  ```
- [ ] Concierge Agent — skeleton only, produces basic ExecutionPlan
- [ ] Companion Agent — responds to freeform message with GPT-4.1
- [ ] LangGraph graph wired — Concierge → Companion → response
- [ ] LangSmith tracing configured — every node visible
- [ ] AsyncPostgresSaver wired for conversation checkpointing
- [ ] POST `/agent/invoke` endpoint — accepts message, returns response

### socialorbit-app (Next.js)
- [ ] Basic signup page — email + password
- [ ] Auth flow — JWT stored in cookie
- [ ] Empty dashboard shell — navbar, sidebar, main area
- [ ] Telegram connect page — display connect link

### Infrastructure
- [ ] Terraform: App Runner service for `socialorbit-api`
- [ ] Terraform: App Runner service for `socialorbit-ai`
- [ ] GitHub Actions: `api.yml` — deploys on `apps/api/**` changes
- [ ] GitHub Actions: `ai.yml` — deploys on `apps/ai/**` changes
- [ ] Telegram webhook registered to production API URL

### Sprint 1 Exit Criteria
- Send a message to the Telegram bot in production
- Receive a response from the Companion Agent
- See the full trace in LangSmith
- Both services running on AWS App Runner

---

## Sprint 2 — Memory + Relationship Graph (Days 4-6)
**Goal:** Bot knows who you are and who matters to you.

### socialorbit-ai
- [ ] Memory Agent — full implementation:
  - Upsert person to Postgres on every relevant message
  - Embed person context → store in Qdrant (per-user namespace)
  - Retrieve relevant people context on each message
- [ ] Person model in Postgres:
  - id, userId, name, relationshipType, priority
  - contactCadence, lastContactDate, culturalContext, notes
- [ ] Qdrant collection setup — per-user namespace isolation
- [ ] Concierge Agent upgraded:
  - Reads full relationship context before producing ExecutionPlan
  - ExecutionPlan includes `contextNeeded` array
  - Reasoning field populated — visible in LangSmith
- [ ] Companion Agent upgraded:
  - Receives relationship context in every call
  - References specific people in responses — never generic

### socialorbit-api
- [ ] `POST /people` — add person to relationship graph
- [ ] `GET /people` — list all people for user
- [ ] `PATCH /people/:id` — update person
- [ ] `POST /interactions` — log an interaction with a person

### socialorbit-app
- [ ] People setup page — add person form
  - Name, relationship type, priority, contact cadence
- [ ] People list — show all people with relationship type badges
- [ ] Connect to API — people persist on save

### Sprint 2 Exit Criteria
- Add 3 people via dashboard
- Send a message referencing one of them in Telegram
- Bot responds with context specific to that person
- LangSmith trace shows Memory Agent retrieval step
- Relationship graph visible in dashboard

---

## Sprint 3 — Intelligence Agent + Daily Brief (Days 7-9)
**Goal:** Bot proactively delivers the daily brief every morning.

### socialorbit-ai
- [ ] Intelligence Agent — full implementation:
  - Read relationship graph — find people overdue for contact
  - Read commitments queue — find upcoming items
  - Read Google Calendar via MCP — find free slots
  - Produce exactly 3 outputs: one action + radar + flag
  - Format for Telegram — clean, scannable, warm
- [ ] Google Calendar MCP integration:
  - OAuth flow for calendar read access
  - `get_upcoming_events` tool
  - `get_free_slots` tool
- [ ] Daily brief scheduler:
  - Cron job runs at 7:30am per user timezone
  - Triggers Intelligence Agent for each active user
  - Delivers brief to Telegram via bot

### socialorbit-api
- [ ] Commitments model in Postgres:
  - id, userId, title, type, priority, dueDate
  - relatedPersonIds, status, notes
- [ ] `POST /commitments` — add commitment
- [ ] `GET /commitments` — list pending commitments
- [ ] `PATCH /commitments/:id` — update status
- [ ] Google Calendar OAuth callback endpoint

### socialorbit-app
- [ ] Commitments page — add, view, edit commitments
- [ ] Google Calendar connect button — OAuth flow
- [ ] Brief preview — show what today's brief would look like

### Sprint 3 Exit Criteria
- Daily brief arrives on Telegram at 7:30am
- Brief contains one action, radar item, and flag
- Each item is grounded in actual relationship and commitment data
- LangSmith trace shows Intelligence Agent reasoning
- Calendar events visible in brief when relevant

---

## Sprint 4 — Research Agent + RAG Evaluation (Days 10-12)
**Goal:** Bot answers real questions with grounded cited responses.

### socialorbit-ai
- [ ] Research Agent — full implementation:
  - Activated via peer-delegation from Companion (primary)
  - Also activated via direct question intent from Concierge
  - Web search tool — OpenAI web search integration
  - RAG retrieval — relationship + cultural frameworks KB in Qdrant
  - Synthesis prompt — always answer the question, never dump links
  - Citation format — source visible in response
- [ ] Peer-delegation pattern:
  - Companion detects insufficient confidence mid-response
  - Calls Research Agent as a tool directly
  - Weaves research result into final response
- [ ] Research KB setup in Qdrant:
  - Seed with relationship, cultural obligation, and personal development content
  - Chunked and embedded on startup
- [ ] RAGAS evaluation:
  - Wrap Research Agent responses in RAGAS scorer
  - Metrics: answer relevance, faithfulness, context recall
  - Log scores to LangSmith as custom metadata
  - Target: > 0.80 on all three metrics

### Sprint 4 Exit Criteria
- Ask a real relationship or cultural question in Telegram
- Receive a grounded, cited, plain-language answer
- LangSmith trace shows peer-delegation from Companion to Research
- RAGAS scores visible in LangSmith metadata
- Score > 0.80 on relevance

---

## Sprint 5 — Nudge Agent + Proactive Agency (Days 13-15)
**Goal:** Bot reaches out without being asked. This is what proves orchestration.

### socialorbit-ai
- [ ] Nudge Agent — full implementation:
  - Runs independently on daily schedule (separate from brief)
  - Reviews relationship graph — gap detection logic
  - Reviews commitments — preparation deadline logic
  - LLM reasoning — decides whether nudge is warranted
  - Confidence threshold — only sends if reasoning supports it
  - Max 2 nudges per day per user — enforced in state
  - Nudge format — warm, specific, one sentence, one suggested action
- [ ] Gap detection logic:
  - Person.lastContactDate vs Person.contactCadence → overdue flag
  - Commitment.dueDate approaching → preparation flag
  - Pattern detection — "you've missed gym 3 times this week"
- [ ] Quality loop:
  - Every Telegram response scored (0-10) before delivery
  - Below 7 → one revision pass with improvement hint
  - Score logged to LangSmith

### Sprint 5 Exit Criteria
- Wait 24 hours — nudge arrives without any user message triggering it
- Nudge is specific and grounded — references actual person and gap
- LangSmith trace shows Nudge Agent running independently
- Quality loop visible in trace — score logged
- Max 2 nudges respected

---

## Sprint 6 — Dashboard Polish + Demo Prep (Days 16-18)
**Goal:** Dashboard looks professional. Demo runs clean in under 5 minutes.

### socialorbit-app
- [ ] Home dashboard — relationship graph summary
  - Cards per person — last contact, health indicator, next recommended action
- [ ] Weekly digest page — rendered beautifully
  - Commitments fulfilled / missed
  - Relationship health per person
  - Next week preview
- [ ] Commitments calendar — visual view of upcoming items
- [ ] Settings page — notification time, timezone, calendar connection
- [ ] Mobile responsive — judges may open on phone

### Demo Preparation
- [ ] Seed demo data — realistic relationship graph
  - 3 family members, 2 friends, 1 mentor, 1 self-commitment
  - Mix of healthy and overdue relationships
- [ ] Stage the demo brief — morning brief pre-generated and ready
- [ ] Stage the research question — answer pre-cached for speed
- [ ] Rehearse full demo 3 times — under 5 minutes each run
- [ ] Backup plan — screenshots if live demo fails
- [ ] LangSmith project clean — only demo traces visible to judges

### Final Checklist
- [ ] All services on production URLs — zero localhost
- [ ] Telegram bot responding in under 3 seconds
- [ ] LangSmith traces clean and readable
- [ ] RAGAS scores passing
- [ ] Dashboard loads in under 2 seconds
- [ ] GitHub repo clean — README, architecture diagram, setup instructions

---

## Sprint Summary

| Sprint | Days | Deliverable |
|---|---|---|
| 0 — Setup | Day 0 | Repo, services, secrets, infra skeleton |
| 1 — Foundation | 1-3 | Message in → agent responds → LangSmith trace visible |
| 2 — Memory | 4-6 | Bot knows your people, responds with context |
| 3 — Intelligence | 7-9 | Daily brief delivered every morning |
| 4 — Research | 10-12 | Grounded cited answers + RAGAS evaluation passing |
| 5 — Nudge | 13-15 | Proactive agent-initiated messages without user trigger |
| 6 — Polish | 16-18 | Dashboard professional, demo rehearsed, everything production |

---

## Risk Register

| Risk | Mitigation |
|---|---|
| Google Calendar OAuth takes too long | Use mock calendar data for demo — real integration in Sprint 3 |
| RAGAS score below 0.80 | Improve research KB seed data and retrieval prompt first |
| Nudge Agent too spammy in testing | Hard-cap at 2/day enforced in state, not just prompt |
| AWS App Runner cold start slow | Keep minimum instances at 1 — add to Terraform config |
| Demo environment different from dev | Demo on production URLs from Sprint 1 — no surprises |
| Scope creep | Anything new goes to P2. No exceptions. PRD is locked. |

---

## Daily Standup Template

Each day, answer three questions:

1. What agent or feature shipped yesterday?
2. What ships today?
3. Is anything blocking the demo?

If the answer to question 3 is yes — stop all P1 work and fix the blocker.

---

*Sprint plan locked. Demo day is the only deadline that matters. Build.*
