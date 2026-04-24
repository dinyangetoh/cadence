# Cadence — Product Requirements Document

**Version:** 1.0
**Date:** 2026-04-23
**Status:** Implementation-ready — Capstone Build
**Owner:** David Inyang-Etoh (Veroliq)

> The engineering source of truth is the **System Design v1.0** document. When this PRD and the System Design conflict on technical matters, the System Design wins. This document owns: product vision, user flows, feature scope, agent behaviour, demo script, and success metrics.

---

## 1. One-Line Summary

Cadence is a relationship revenue protection system for financial advisors — it monitors your entire book of business, detects which client relationships are drifting toward loss, and tells you exactly who to call today and why.

> *"Your CRM stores your clients. Cadence protects your revenue."*

---

## 2. The Problem

A financial advisor managing 80–120 client relationships earns their living entirely from those relationships. Their AUM is their revenue. Their relationships are their moat. And their biggest competitive threat is not a better product — it is an advisor who was more present.

The pain is specific and expensive:

- A client hasn't heard from their advisor in 127 days. A competing advisor called three weeks ago. The assets move quietly. The advisor finds out in an account statement.
- An advisor promised to send research six weeks ago. The client remembers. The advisor forgot. Trust erodes on the silence.
- A client's daughter just started university. Tuition planning is a natural, valuable conversation. The advisor doesn't know. The meeting never happens.
- An annual review is in 12 days. The client asked about alternative investments last year. The advisor has no record of it. The call feels transactional. The relationship feels like a number.
- A client mentioned their business might sell. Three months later it did. The advisor didn't call. Someone else handled the $4M in proceeds.

None of this shows up in a CRM report. CRMs store data. They don't reason. They don't know that 127 days of silence plus a life event plus a competitor call is a client about to leave. They don't know that a six-week-old unfulfilled commitment is eroding trust right now.

**The advisor knows their business lives on relationships. They don't have a system to protect them.**

---

## 3. The Solution

Cadence maintains a living intelligence layer across the advisor's entire book of business.

It ingests every interaction — voice notes after calls, calendar meetings, email threads — and builds a relationship graph with full context: what was discussed, what was promised, what life events matter, how long since meaningful contact, what the revenue risk is if this relationship drifts further.

Every morning it delivers a brief: three items, no more. The highest-risk relationship that needs attention today. What's approaching that needs preparation. What commitment is overdue and becoming a trust problem.

Throughout the day, the advisor can ask it anything about a client, log a call with a 90-second voice note, or ask for help preparing for a difficult conversation. The relationship graph updates in real time.

When something needs attention and the advisor hasn't acted, Cadence reaches out proactively. Not a reminder. A specific, contextual nudge grounded in the actual relationship.

**Not a CRM. An intelligence layer that protects what the CRM stores.**

---

## 4. Target User — Beachhead

**Independent financial advisor (RIA), managing $10M–$200M AUM across 60–150 client relationships.**

Specific profile:
- Left a wirehouse (Merrill, Morgan Stanley, Wells Fargo) to go independent
- Owns their client relationships — they are the product, not the firm's brand
- Already paying for a CRM (Redtail, Wealthbox, or Salesforce) that they use inconsistently
- Manages relationships personally — no dedicated relationship manager on staff
- Earns 0.8–1.0% annually on AUM — one retained $1.5M client = $12,000–15,000/year
- Loses sleep about which client is drifting without them knowing

**Why this user for capstone:** Every judge in a fintech or AI context has had a financial advisor, knows what a good one looks like, and immediately understands the problem. The ROI calculation is a 30-second conversation. The demo scenario feels real because it is real.

**Adjacent verticals (post-capstone):**
- Commercial insurance brokers (renewal-driven, relationship-dependent)
- Recruitment / executive search consultants (candidate and hiring manager relationships)
- Commercial real estate brokers (long deal cycles, relationship-won mandates)
- Account executives at SaaS companies (renewal and expansion)

---

## 5. Why Not a CRM

This question will be asked. The answer must be ready.

CRMs are passive. They store what you give them. They surface nothing. They require the advisor to remember to log, to remember to check, to remember to act. The whole problem is that advisors are busy and forget. A tool that requires active use to deliver value is the tool that gets abandoned.

Cadence is proactive. It ingests automatically (voice, email, calendar). It surfaces without being asked. It acts on schedule without user trigger. The advisor's job is to make the call. Cadence handles everything else.

The comparison is not "Cadence vs CRM." The comparison is "Cadence plus your existing CRM vs your existing CRM alone." Advisors keep their CRM for compliance. They use Cadence to protect revenue.

---

## 6. The Five Agents

### Concierge Agent
- Entry point for every incoming message — Telegram or Dashboard
- Reads the message, the full relationship context, and conversation history
- Produces a dynamic `ExecutionPlan` via chain-of-thought LLM reasoning
- The `reasoning` field is always populated — visible in LangSmith trace
- Routes to the correct agents in the correct sequence
- No hardcoded if/else routing — two similar messages can produce completely different plans
- Model: `gpt-4o-mini`

### Memory Agent
- Maintains the relationship graph for every client in the advisor's book
- Every person: name, AUM, relationship type, contact cadence, interaction history, open commitments, life events, risk level
- Every voice note, email signal, and calendar meeting updates the graph
- Qdrant (semantic retrieval of relationship narratives) + Aurora pgvector (structured history + cross-join queries)
- Per-user isolation — one advisor's book never leaks to another

### Intelligence Agent
- The daily brief engine
- Reads Google Calendar (MCP), relationship graph, open commitments, risk scores
- Reasons about revenue priority — a $2M AUM client at risk outweighs a $200k client with a routine check-in
- Produces exactly three items: one_action · radar · flag
- Never more than three. Discipline is a feature.
- Runs on schedule every morning via EventBridge → SQS → Lambda
- Activates on demand when advisor asks "what does my book look like today?"

### Companion Agent
- The conversational core — professional, precise, contextually warm
- References specific relationship context in every response — client name, history, AUM, commitments
- Acknowledges the professional reality before offering strategy
- Peer-delegates to Research Agent when a question needs grounded evidence
- Delivers single, specific, actionable responses — never a menu of options
- Never gives advice that could apply to any client in any situation
- Model: `gpt-4.1` — conversation quality is non-negotiable

### Research Agent
- Activates via peer-delegation from Companion or explicit advisor question
- pgvector semantic search over relationship and financial advisory knowledge base
- OpenAI web search tool for current information
- Returns plain-language cited answers grounded in the advisor's specific context
- Never returns a link dump — always synthesises into a direct answer
- Always connects the research to the specific client situation where relevant

**Plus two quality nodes (not user-facing agents):**

**Quality Node:** Self-scores every Companion response 0.0–1.0. If score < 0.70, retries the Companion node (max 2 retries). Ensures no substandard response reaches the advisor.

**Judge Node:** Runs async after every response is delivered. Uses `gpt-4o-mini` (different model from Companion to prevent self-evaluation bias) to score helpfulness, empathy, groundedness, and safety. Results stored in `agent_runs` table and visible in LangSmith. Enables quality trend tracking over time and across prompt versions.

---

## 7. Features

### Must Have — P0 (Demo Day Blockers)

| Feature | Description | Agent |
|---|---|---|
| Morning brief | Delivered at advisor's configured time via Telegram — one action, radar, flag. Max 3 items | Intelligence |
| Intent detection | Natural language → `ExecutionPlan` via LLM reasoning. No slash commands | Concierge |
| Voice note logging | Advisor records 90 seconds after a client call. Whisper transcribes. Memory Agent extracts entities, updates graph, logs interaction, creates any commitments mentioned | Memory |
| Relationship graph | Full client profiles — AUM, interaction history, open commitments, life events, risk level, days since contact | Memory |
| Commitment tracking | Every commitment the advisor makes — extracted from voice notes and conversation — tracked until fulfilled or overdue | Memory + Companion |
| Companion conversation | Freeform Telegram chat grounded in relationship context. Context-specific, never generic | Companion |
| Research on demand | Advisor asks any advisory or relationship question. Gets grounded, cited, context-specific answer | Research |
| Confirmation pattern | Before any state change (new commitment, interaction logged, person updated) — bot confirms in natural language | Companion |
| Proactive nudges | Agent-initiated Telegram messages — max 2/day. Triggered by relationship drift, overdue commitments, upcoming renewals, life event windows | Nudge (Lambda) |
| Book health dashboard | Web dashboard showing all clients sorted by revenue risk. Green/amber/red risk levels. Days since contact. Open commitments. Upcoming renewals | Dashboard |
| LangSmith observability | Full trace per conversation. `ExecutionPlan.reasoning` visible. Every agent step traced. Token counts and cost per run | Infrastructure |
| Production deployment | ECS Fargate on AWS (not localhost). Terraform-provisioned. GitHub Actions CI/CD | Infrastructure |
| RAGAS evaluation | Research response quality scored on faithfulness, relevancy, precision, recall | Evaluation |
| Agent-as-a-Judge | Every response evaluated post-delivery. Quality scores in LangSmith. Trends visible | Evaluation |
| Demo seed data | Seeded advisor with 12 client relationships at varied risk levels, 6 months of interaction history, open commitments | Demo |

### Should Have — P1 (Demo Stronger)

| Feature | Description |
|---|---|
| CSV client import | Advisor exports client list from any CRM as CSV. Cadence parses → bootstraps relationship graph. One-time onboarding accelerator |
| Google Calendar integration | MCP. Reads upcoming meetings. Post-meeting prompt for voice note. Informs Intelligence Agent brief |
| Draft message | From book health dashboard — one tap → Cadence drafts a contextually appropriate message to the selected client |
| Relationship health score | Per-client composite score: recency × commitment fulfilment × life event coverage × AUM weight |
| Revenue at risk summary | "What's the total revenue at risk in my book right now?" — real-time aggregate query |
| Weekly digest | Sunday evening — book health movement, commitments fulfilled vs missed, next week preview, one recommended action |

### Nice to Have — P2 (Post Capstone)

| Feature | Description |
|---|---|
| Gmail / Outlook read integration | Read-only OAuth. Cadence identifies client emails, updates last contact dates, extracts signals automatically |
| Referral tracking | Track which clients send referrals. Surface opportunities to deepen relationships with high-referral clients |
| Renewal pipeline view | All upcoming renewals sorted by date and AUM. Preparation checklist per client |
| Multi-advisor firm dashboard | Manager view — aggregate book health across a team of advisors |
| Billing | Stripe. $149/month solo, $99/seat team |
| WhatsApp interface | Alternative to Telegram for markets where WhatsApp dominates |

---

## 8. User Flows

### 8.1 Onboarding

```
1. Advisor signs up at dashboard (email + password)
2. Connects Telegram account via one-time link token
3. (P1) Uploads CSV client export from existing CRM
   → Memory Agent parses → relationship graph bootstrapped with all clients
4. (P1) Connects Google Calendar via OAuth
5. Sets brief delivery time (default 07:30 local)
6. Records first voice note (guided tutorial)
   → Demonstrates extraction → builds trust in the system
7. Book health dashboard populates
8. First morning brief arrives next day at configured time
```

### 8.2 Daily Brief (Telegram — proactive, Lambda-triggered)

Delivered every morning at the advisor's configured `brief_time` via EventBridge → SQS → Lambda.

```
Good morning Michael.

Your book needs attention in three places today.

URGENT: The Okafor account — 134 days since your last meaningful 
conversation. $2.1M AUM. Grace's daughter starts university in 
3 weeks. This is your window. Call this morning.

RADAR: Henderson annual review in 12 days. Last year David asked 
about alternative investments. You said you'd look into it. No 
record of follow-up. Prepare a position before you get on that call.

FLAG: You told James Chen you'd send the infrastructure bond 
analysis. That was 14 days ago. He hasn't mentioned it. He noticed.
```

Rules:
- Exactly three items — never more
- Every item references a specific client by name
- Every item includes the revenue context (AUM or commitment value)
- Framing is revenue-risk, not guilt

### 8.3 Voice Note Logging (Telegram)

```
1. Advisor finishes a client call
2. Sends voice message to Cadence Telegram bot
3. Whisper transcribes (< 10 seconds for 90-second note)
4. Memory Agent processes transcript:
   - Identifies client(s) mentioned
   - Extracts interaction summary
   - Extracts any commitments ("I told her I'd send...")
   - Extracts life events ("she mentioned her daughter...")
   - Updates days_since_contact to today
   - Recalculates risk level
5. Cadence responds with confirmation:
   "Got it. I've updated Grace's profile.
   Commitment logged: send portfolio scenarios by Friday.
   Noted: Amara's starting UT Austin in September.
   The Okafor account has moved from red to amber."
6. Advisor confirms or corrects
7. Interaction written to Aurora, embedding updated
```

### 8.4 Freeform Conversation (Telegram)

Advisor types anything in natural language. No commands required.

Examples:

- *"How do I bring up the Henderson renewal without it feeling transactional?"*
  → Concierge: research_request + companion. Memory loads Henderson context. Research retrieves renewal conversation frameworks. Companion synthesises into specific Henderson advice.

- *"I think James might be looking at other advisors"*
  → Concierge: companion. Memory loads Chen context (14-day overdue commitment). Companion connects the feeling to the specific trust gap and gives one concrete action.

- *"What's my book look like today?"*
  → Concierge: intelligence_query. Intelligence Agent produces real-time book health summary. Highest risks highlighted.

- *"Just spoke to Folake — she confirmed the sale closed at $4.2M and wants a deployment strategy by end of month"*
  → Concierge: interaction_log + commitment_create. Memory updates Folake profile. Commitment created with due date. Confirmation sent.

### 8.5 Book Health Dashboard

The web dashboard the advisor opens on Monday mornings and before important calls.

**Main view — all clients, sorted by priority score:**

| Client | AUM | Risk | Last Contact | Open Items | Renewal |
|---|---|---|---|---|---|
| James Chen | $890k | 🔴 | 18 days | Bond analysis overdue | — |
| Grace Okafor | $2.1M | 🔴 | 134 days | — | — |
| David Henderson | $1.65M | 🟡 | 22 days | Alt investment research | 12 days |
| Folake Bello | $3.2M | 🟢 | 8 days | Deployment strategy (5 days) | — |

Click any row → full relationship view:
- Complete interaction timeline
- All open commitments with days overdue
- Life events logged
- Contact cadence vs actual cadence gap
- (P1) One-tap draft message button

### 8.6 Proactive Nudge (Telegram — agent-initiated, max 2/day)

Lambda nudge worker runs daily at 09:00 UTC, evaluates every client in every advisor's book, and sends nudges where warranted.

Nudge triggers:
- `relationship_gap`: days_since_contact > contact_cadence × 1.5 AND AUM > threshold
- `commitment_overdue`: commitment.due_date passed AND status = "pending"
- `renewal_approaching`: renewal_date within 21 days AND no recent contact
- `life_event_window`: life event logged within 30 days AND no contact since event
- `competitor_signal`: unusual pattern (sudden fee questions, statement requests)

Example nudge:
```
Michael — Grace Okafor hasn't heard from you in 134 days. Her 
daughter starts university in 3 weeks. That's your natural reason 
to call. A $2.1M relationship shouldn't go this quiet.
```

Frequency guard: `nudge_log` unique constraint on (user_id, day, kind) prevents duplicate nudges. Maximum 2 nudges per advisor per day regardless of how many triggers fire.

---

## 9. Technical Architecture Summary

> Full specification: System Design v1.0. This section is a product-level summary only.

### 9.1 Services

| Service | Stack | Where | Role |
|---|---|---|---|
| `services/core` | NestJS (Node.js 20) | ECS Fargate — public subnet | Auth, CRUD, Telegram webhook, SSE proxy |
| `services/ai` | FastAPI + LangGraph (Python 3.12) | ECS Fargate — private subnet | Agent graph, RAG, SSE bus |
| `workers` | Python 3.12 | AWS Lambda (VPC-attached) | Brief + nudge (scheduled) |
| `apps/web` | Next.js 15 | Vercel | Dashboard |

### 9.2 Data

| Store | What | Tech |
|---|---|---|
| Primary DB | All structured data | Aurora PostgreSQL 16.4 |
| NestJS tables | Users, people, interactions, commitments, calendar | Prisma ORM |
| AI tables | Agent runs, embeddings, briefs, nudge log, chat | SQLModel + Alembic |
| Vector store | Research KB + relationship narrative embeddings | pgvector on Aurora |
| Cache / SSE bus | Rate limits, cost tracking, SSE event streams | ElastiCache Valkey |

### 9.3 AI Stack

| Component | Tool |
|---|---|
| Orchestration | LangGraph StateGraph |
| Companion | OpenAI GPT-4.1 |
| All other agents | OpenAI GPT-4o-mini |
| Agent-as-a-Judge | OpenAI GPT-4o-mini (different from Companion) |
| Embeddings | OpenAI text-embedding-3-large |
| Transcription | OpenAI Whisper |
| LLM traces | LangSmith (every run, all nodes) |
| RAG evaluation | RAGAS |

### 9.4 Infrastructure

- Custom VPC: public subnets (core + ALB), private subnets (ai + Aurora + Valkey + Lambda)
- One ALB (public). `services/ai` has no ALB target group — accessible only from `services/core` security group via VPC routing
- NAT Gateway: one, for OpenAI + LangSmith + Telegram API egress from private subnets
- Terraform: 100% IaC. `terraform apply` provisions the full environment. `terraform destroy` tears it down
- CI/CD: GitHub Actions with OIDC (no long-lived credentials). Path-filtered per service
- 24hr demo cost: ~$4.25. Destroy after demo

---

## 10. Agent Orchestration Patterns

These five patterns must be visible in the LangSmith trace. They are what distinguish Cadence from a chatbot with a database.

| Pattern | How it's implemented | Where it's visible |
|---|---|---|
| Dynamic planning | Concierge produces per-message `ExecutionPlan` via LLM chain-of-thought — never hardcoded routing | LangSmith trace: `reasoning` field in metadata |
| Peer delegation | Companion calls Research Agent as a registered tool mid-response when KB needed | LangSmith trace: nested Research span inside Companion span |
| Proactive agency | Nudge Agent fires on schedule without any user message — independently evaluates every relationship | Lambda invocation logs, nudge_log table, Telegram delivery |
| Shared state | All agents read and write `CadenceState` via LangGraph — memory loaded once, used by all downstream nodes | LangSmith trace: state visible at each node |
| Quality loop | Quality node self-scores. Retries Companion if < 0.70. Judge node evaluates async post-delivery | LangSmith: quality_score in trace. agent_runs: judge_score |

---

## 11. Demo — The 5-Minute Script

**Setup:** Seeded demo account — Michael Adeyemi, independent RIA, Houston. 12 clients at varied risk levels, 6 months of interaction history, 3 open commitments, 2 upcoming renewals.

| Time | Action | What it proves |
|---|---|---|
| 0:00 | Hook — "Your CRM stores your clients. It doesn't protect your revenue." | Problem lands in 10 seconds |
| 0:15 | Morning brief on Telegram — read aloud: Okafor (134 days, $2.1M, university), Henderson (renewal 12 days, overdue research), Chen (bond analysis 14 days overdue) | Intelligence Agent. Revenue-risk framing. Exactly 3 items |
| 1:00 | Michael records 60-second voice note: "Just spoke to Grace Okafor — Amara got into UT Austin, she wants to keep more liquid for 4 years, I told her I'd send scenarios by Friday. Emmanuel seemed anxious." | Whisper transcription. Memory update in real time. Commitment extraction. Risk score change from red to amber |
| 2:00 | Cadence response read aloud: updated Grace, commitment logged, Okafor moved to amber | Real-time relationship graph update visible |
| 2:20 | Michael types: "How do I talk to a client about reducing equity exposure they're emotionally attached to?" + "Specifically thinking about Grace — her late father left the position" | Research Agent + peer delegation. Context-specific answer. Father detail used |
| 3:15 | Open Langfuse trace: show ExecutionPlan reasoning, Research span nested inside Companion, quality score, judge score, cost $0.003 | Full orchestration visible. Evaluation pipeline live |
| 3:45 | Open book health dashboard. Show client table sorted by risk. Click Chen row — open commitment highlighted. Tap "draft message" | Professional product feel. One-tap to action |
| 4:20 | Final Telegram message: "What's the total revenue at risk in my book?" → Cadence: $4.2M high risk, $9.8M amber, estimated $14,200 at-risk annual fees, 3 calls this week recover $8,400 | Revenue quantification. The number that closes the sale |
| 4:50 | Close — "Your CRM stores your clients. Cadence protects your revenue." | Callback to opening. Emotional close |

---

## 12. Capstone Criteria Coverage

| Criterion | Implementation | Evidence in demo |
|---|---|---|
| RAG | pgvector on Aurora — research KB + relationship narrative embeddings | Research Agent response uses KB retrieval |
| RAG evaluation | RAGAS CI gate — faithfulness ≥ 0.85, relevancy ≥ 0.80. Scores in CI PR comments | CI pipeline screenshot |
| Multi-agent orchestration | 5 agents + quality + judge. LangGraph StateGraph, conditional routing, peer delegation, proactive Nudge Agent | LangSmith trace |
| Tool calling | Web search (Research), Google Calendar read (Intelligence), voice transcription (Whisper), commitment logging | Demo moments 2 + 3 |
| MCP | Telegram Bot API (webhook) + Google Calendar (OAuth) | Morning brief delivery + calendar context |
| Memory | Relationship graph updated from every interaction. AsyncPostgresSaver for LangGraph checkpointing | Voice note → graph update demo |
| Production deployment | ECS Fargate. Terraform IaC. GitHub Actions CI/CD. Custom VPC. All AWS | `terraform apply` screenshot. Live URLs |
| Observability | LangSmith full traces. CloudWatch dashboards (Core, AI, Workers, Cost). structlog. Custom metrics | Langfuse trace screenshot in demo |
| Evaluation | Agent-as-a-Judge (post-delivery, async). RAGAS pipeline. 20+ golden cases. CI eval gate | judge_score in trace. CI passing |
| Frontend | Next.js dashboard (Vercel) + Telegram as primary interface | Book health dashboard demo |
| Cost guardrails | Rate limiting, daily cap, per-run cap, run timeout — all Valkey-backed | Guardrail section in system design |
| IaC + CI/CD | Full Terraform. GitHub Actions OIDC. Path-filtered per service. Eval gate blocks deploy | Terraform module tree. CI screenshots |

---

## 13. Launch Readiness Checklist

### Agents
- [ ] Concierge Agent produces `ExecutionPlan` with populated `reasoning` field via LLM chain-of-thought
- [ ] Memory Agent loads relationship graph in every run — people, interactions, commitments
- [ ] Intelligence Agent produces exactly 3 items — one_action, radar, flag — with revenue-risk framing
- [ ] Companion Agent responses reference specific client context — name, AUM, history, commitments
- [ ] Research Agent returns cited, grounded answers via pgvector + web search
- [ ] Nudge Agent fires via Lambda on schedule — max 2/day per advisor enforced
- [ ] Quality node self-scores and retries if score < 0.70
- [ ] Judge node runs async, scores are in `agent_runs` table and LangSmith

### Telegram Interface
- [ ] Bot live and responding in production
- [ ] Voice note received → transcribed → relationship graph updated → confirmation sent
- [ ] Morning brief delivered at configured time
- [ ] Freeform conversation working — no slash commands required
- [ ] Confirmation pattern working before any state change
- [ ] Proactive nudges firing on schedule

### Dashboard
- [ ] Signup and Telegram connect flow working end-to-end
- [ ] Book health view — all clients sorted by priority score
- [ ] Individual client view — interaction timeline, open commitments, risk score
- [ ] (P1) Draft message button working on client row
- [ ] (P1) CSV import working — parses client list, bootstraps relationship graph

### Infrastructure (all Terraform-provisioned)
- [ ] `terraform apply` completes cleanly from `infra/terraform/envs/dev`
- [ ] Custom VPC provisioned — public + private subnets, NAT Gateway, route tables
- [ ] ECS cluster running — core service healthy (public subnet, ALB)
- [ ] ECS ai service running — private subnet, security group restricts to core-sg only
- [ ] Aurora PostgreSQL cluster running — pgvector extension enabled
- [ ] ElastiCache Valkey running — Redis Streams accessible
- [ ] SQS queues + DLQs provisioned — brief-scan + nudge-scan
- [ ] Lambda workers deployed — SQS event source mappings active
- [ ] EventBridge cron rules active — brief + nudge schedules
- [ ] ECR repos provisioned — core, ai-fargate, ai-lambda images pushed
- [ ] Secrets Manager entries populated — all 7 secrets
- [ ] CloudWatch dashboards live — Core, AI, Workers, Cost
- [ ] CloudWatch alarms active — DLQ depth, latency, cost spike, error rate
- [ ] SNS topic + subscription for alarm notifications

### CI/CD
- [ ] `core.yml` — triggers on `services/core/**`, lint → test → prisma validate → build → ECS deploy
- [ ] `ai.yml` — triggers on `services/ai/**`, ruff → mypy → pytest → schema check → eval gate → build → ECS + Lambda deploy
- [ ] `web.yml` — triggers on `apps/web/**`, deploys to Vercel
- [ ] `infra.yml` — terraform plan on PR, apply on merge with manual approval gate
- [ ] GitHub OIDC role configured — no long-lived AWS credentials
- [ ] Eval gate blocking deploys on quality regression
- [ ] RAGAS scores posting as PR comments

### Observability
- [ ] LangSmith tracing live — `ExecutionPlan.reasoning` visible in every trace
- [ ] Agent-as-a-Judge scores visible in LangSmith evaluation tab
- [ ] RAGAS evaluation running in CI on `services/ai/**` changes
- [ ] CloudWatch cost dashboard emitting daily LLM spend metric
- [ ] `judge_score` and `quality_score` populated in `agent_runs` table

### Quality and Demo Readiness
- [ ] 20+ golden test cases in `evals/datasets/golden.jsonl` — covering all agent types
- [ ] RAGAS scores meeting thresholds in CI
- [ ] Agent-as-a-Judge overall score ≥ 0.75 on golden dataset
- [ ] Demo seed data loaded — Michael Adeyemi account with 12 clients
- [ ] Demo rehearsed end-to-end, under 5 minutes, zero failures
- [ ] ECS Fargate services pre-warmed 30 minutes before demo slot
- [ ] All demo URLs are production — no localhost

---

## 14. Success Metrics (Demo Day)

| Metric | Target |
|---|---|
| Morning brief delivered correctly | 100% — one action, radar, flag, revenue-risk framing |
| Voice note → graph update latency | < 15 seconds end-to-end |
| Intent detection accuracy | > 85% correct routing on golden dataset |
| RAGAS faithfulness | ≥ 0.85 |
| RAGAS answer relevancy | ≥ 0.80 |
| Agent-as-a-Judge overall | ≥ 0.75 on golden dataset |
| LangSmith trace completeness | 100% of runs traced — ExecutionPlan reasoning visible |
| Proactive nudge delivery | 100% of scheduled nudges delivered |
| Demo duration | Under 5 minutes, zero failures |
| Revenue at risk query | Correct aggregate with accurate client breakdown |

---

## 15. Out of Scope (Capstone)

- Gmail / Outlook email integration (P2 — CSV import covers onboarding for demo)
- Billing and payments
- Multi-advisor firm dashboard
- WhatsApp interface
- Mobile app
- Open source release
- Multi-language support
- Referral tracking and pipeline view
- Compliance documentation generation
- Integration with broker-dealer approved vendor lists

---

## 16. Post-Capstone Roadmap

**Sprint 1 (Month 1–2):** Gmail/Outlook read OAuth integration. Referral tracking. Weekly digest delivery.

**Sprint 2 (Month 3–4):** Multi-advisor firm dashboard. Aggregate book health across advisor teams. VP of Engineering / team lead vertical exploration.

**Sprint 3 (Month 5–6):** Billing (Stripe). $149/month solo, $99/seat team pricing. Broker-dealer approved vendor list application (LPL Financial, Raymond James).

**Series A story:** Relationship revenue protection platform for $300k+ RIAs. 100 paying advisors. Expansion into commercial insurance and recruitment. The relationship graph becomes the most valuable professional asset an advisor owns — it moves with them between firms.

---

*Cadence PRD v1.0 — repositioned from SocialOrbit. Technical sections (§9) reference System Design v1.0 as source of truth. Product vision, user flows, agent behaviours, demo script, and success metrics are owned by this document.*
