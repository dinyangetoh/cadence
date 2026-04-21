# SocialOrbit — Product Requirements Document
**Version:** 2.0 · **Status:** Capstone Build · **Owner:** David Inyang-Etoh

---

## 1. One-Line Summary

**SocialOrbit** is an AI companion that helps busy professionals stay present for the people and commitments that matter most — outside of work.

> *"Your work has systems. Now your life does too."*

---

## 2. The Problem

High-performing professionals have mastered managing work. Sprints are planned. Meetings are scheduled. Deadlines are tracked.

Their personal lives have no equivalent system.

- Kids need one-on-one time that keeps getting postponed
- A parent hasn't been called in 3 weeks
- A friend's wedding is in 10 days and no gift has been bought
- A naming ceremony, a funeral, a family visit — culturally non-negotiable, mentally untracked
- A gym goal quietly abandoned after week two
- A mentor relationship that's gone cold
- The guilt compounds silently until something important is missed

No reminder app solves this. Reminders fire on schedules. They don't reason about which commitment matters most *this specific week* given everything else happening in a person's life.

**Work has Jira. Life has nothing.**

---

## 3. The Solution

A Telegram-first AI companion backed by a clean web dashboard.

**Telegram** handles everything conversational — the daily brief, freeform chat, quick logging, proactive nudges. Available at any moment, zero friction, no app to open.

**Dashboard** handles setup, the relationship graph, commitments calendar, and weekly digest.

The AI reasons across the user's calendar, relationship history, pending commitments, and personal context — and surfaces the right action at the right moment. Not a reminder. A recommendation grounded in full context.

---

## 4. Target User

**Primary:** Busy adult professional aged 24-45 whose work life is organised but personal life is fragmented.

Includes:
- Developer or engineer with packed sprint calendar
- Founder juggling product and people simultaneously
- 24-year-old supporting parents and siblings while building a career
- Parent balancing kids, extended family, and social obligations
- Professional with active social circle and recurring cultural commitments

**Why this user for capstone:** Every judge in that room is this person. The problem is felt immediately. No explanation needed.

---

## 5. Core User Flows

### 5.1 Onboarding (Dashboard)
1. User signs up at dashboard
2. Connects Telegram account via one-time link
3. Adds people who matter — name, relationship type, priority, contact cadence
4. Adds known upcoming commitments
5. Connects Google Calendar (MCP) for schedule awareness
6. Daily brief begins next morning at configured time

### 5.2 Daily Brief (Telegram — proactive)
Every morning the Intelligence Agent delivers exactly three things:
- **One action today** — the single most important non-work human thing to do today
- **This week's radar** — what's approaching that needs preparation
- **The flag** — something the system noticed that the user hasn't acted on

Never more than three. Discipline is a feature.

### 5.3 Freeform Conversation (Telegram)
User types anything in natural language. No commands required.
- Rant about a situation → Companion Agent responds
- Ask a relationship or parenting question → Research Agent activates
- Log an interaction → Memory Agent updates
- Add a commitment → confirmed and stored
- Request advice → context-aware response

Intent detected automatically. Confirmation always requested before state changes.

### 5.4 Proactive Nudge (Telegram — agent-initiated)
The Nudge Agent monitors the relationship graph independently and decides when to reach out:
- Relationship gap detected ("23 days since you called your mum")
- Upcoming commitment needs preparation ("Wedding in 8 days — no gift logged")
- Personal commitment slipping ("Gym goal: 0 sessions this week, 3 remaining days")
- One-on-one deficit detected ("12 days since quality time with your eldest")

Maximum 2 proactive messages per day. Helpful not spammy.

### 5.5 Weekly Digest (Telegram + Dashboard)
Every Sunday evening:
- Commitments fulfilled and missed this week
- Relationship health per person — who needs attention
- Next week preview — what's coming, what needs action
- One recommended action for the week ahead

---

## 6. The Five Agents

### Concierge Agent
- Entry point for every incoming message
- Reads message + full relationship context + conversation history
- Produces a dynamic `ExecutionPlan` with explicit reasoning
- Routes to the correct agents in the correct sequence
- LLM reasoning throughout — no hardcoded if/else routing
- Two superficially similar messages can produce completely different plans

### Memory Agent
- Maintains the relationship graph for every user
- Every person: name, relationship type, priority level, interaction history, cultural context
- Self as a relationship type — personal health goals, self-commitments
- Every conversation updates the graph
- Qdrant (semantic retrieval) + Postgres (structured history)
- Per-user isolation — relationship data never crosses users

### Intelligence Agent
- The daily brief engine
- Reads Google Calendar (MCP), relationship graph, commitments queue
- Reasons about priority — distinguishes culturally non-negotiable from optional
- Produces exactly: one action + radar + flag
- Runs on schedule every morning; activates on demand when user asks

### Companion Agent
- The conversational core — warm, non-judgmental
- Listens before advising — emotional support is the first job
- References relationship context in every response — never generic
- Peer-delegates to Research Agent when a question needs grounded answers
- GPT-4.1 — conversation quality is non-negotiable here

### Research Agent
- Activates via peer-delegation from Companion or explicit user question
- Web search + RAG over relationship, cultural, and personal development frameworks
- Returns plain-language cited answers — never a link dump
- Always answers the actual question asked

---

## 7. Features

### Must Have — P0 (Demo Day Blockers)
| Feature | Description |
|---|---|
| Telegram bot live | Webhook deployed, responding to messages in production |
| Daily brief | Morning delivery — one action, radar, flag. Max 3 items |
| Intent detection | Natural language → ExecutionPlan. No slash commands |
| Confirmation pattern | Bot confirms before any state change. Natural phrasing |
| People profiles | Add anyone — family, friends, mentors, self — with relationship type and priority |
| Commitments tracking | Fixed events, recurring commitments, floating duties |
| Companion conversation | Freeform chat grounded in relationship context |
| Research on demand | Web search + RAG — plain language cited answers |
| Memory persistence | Every conversation updates the relationship graph |
| Proactive nudges | Agent-initiated messages — max 2/day |
| LangSmith observability | Full trace per conversation. Every agent step visible |
| Dashboard — onboarding | Signup, Telegram connect, people setup |
| Dashboard — weekly digest | Rendered digest with relationship health view |
| Google Calendar MCP | Schedule awareness for brief generation and nudge timing |
| AWS App Runner deployment | Production — not localhost |
| RAGAS evaluation | Research response quality scored on relevance and grounding |

### Should Have — P1 (Demo Stronger)
| Feature | Description |
|---|---|
| Voice note support | Transcribed and stored in relationship memory |
| Self layer | Personal commitments — gym, doctor, rest, self-care tracked alongside people |
| Cultural priority weighting | Certain commitments flagged as non-negotiable (funerals, dedications, ceremonies) |
| Partner shared access | Two users share one relationship graph |
| Relationship health score | Visual per-person health indicator on dashboard |

### Nice to Have — P2 (Post Capstone)
| Feature | Description |
|---|---|
| WhatsApp interface | Alternative to Telegram |
| Gift suggestions | Research Agent recommends gifts by relationship level and budget |
| Spending tracker | Log money spent on commitments and relationships |
| Billing | Stripe / Flutterwave NGN |
| Mobile app | React Native, post-validation |
| Open source release | Core engine, hosted version paid |

---

## 8. Agent Orchestration Patterns

These patterns distinguish genuine multi-agent orchestration from a disguised workflow. All five must be visible in the LangSmith trace.

| Pattern | Implementation |
|---|---|
| Dynamic planning | Concierge produces per-message `ExecutionPlan` via LLM reasoning — not if/else |
| Peer delegation | Companion calls Research Agent as a tool mid-response when KB is insufficient |
| Proactive agency | Nudge Agent acts independently on schedule without any user trigger |
| Shared state | All agents read and write the same `OrbitState` via LangGraph |
| Quality loop | Response scored before Telegram delivery — revised if below threshold |

---

## 9. Technical Architecture

### Services
```
socialorbit-api     NestJS — Telegram webhook handler, auth, REST API
socialorbit-ai      FastAPI — LangGraph pipeline, RAG, all agents
socialorbit-app     Next.js — dashboard (Vercel)
```

### Data Layer
```
Postgres (Neon)          Users, people, commitments,
                         interaction logs, session state
Qdrant Cloud             Relationship memory + research KB
                         Per-user collection isolation
Redis (Upstash)          Queue, rate limiting, session cache
AsyncPostgresSaver       LangGraph conversation checkpointing
```

### AI Layer
```
LangGraph                Multi-agent orchestration
OpenAI GPT-4.1           Companion Agent — conversation quality
OpenAI GPT-4o mini       Concierge, Intelligence, Research, Nudge
Qdrant                   RAG retrieval — relationship KB + research KB
LangSmith                Observability — full trace per conversation
RAGAS                    RAG evaluation — research response quality scoring
```

### Integrations
```
Telegram Bot API         Conversational interface (MCP)
Google Calendar          Schedule awareness (MCP)
OpenAI Web Search        Research Agent live search
OpenAI Whisper           Voice note transcription (P1)
```

### Deployment
```
AWS App Runner           socialorbit-api + socialorbit-ai
Vercel                   socialorbit-app (dashboard)
GitHub Actions           Path-filtered CI/CD per service
Terraform                IaC for all AWS resources
```

### Monorepo Structure
```
socialorbit/
├── apps/
│   ├── api/             NestJS
│   ├── ai/              FastAPI + LangGraph
│   └── app/             Next.js dashboard
├── packages/
│   └── types/           Shared TypeScript types
├── infra/
│   └── terraform/       AWS IaC
└── .github/
    └── workflows/
        ├── api.yml      Deploys on apps/api/** changes
        ├── ai.yml       Deploys on apps/ai/** changes
        └── app.yml      Deploys on apps/app/** changes
```

---

## 10. Core Data Models

### Person (Relationship Graph Node)
```typescript
{
  id: string
  userId: string
  name: string
  relationshipType: 'family' | 'friend' | 'mentor' |
                    'colleague' | 'self' | 'other'
  priority: 'high' | 'medium' | 'low'
  contactCadence: number          // days between expected contact
  lastContactDate: Date
  culturalContext: string         // optional — e.g. "Nigerian extended family"
  notes: string                   // free-form context
  interactionHistory: Interaction[]
}
```

### Commitment
```typescript
{
  id: string
  userId: string
  title: string
  type: 'fixed_event' | 'recurring' | 'floating'
  priority: 'non_negotiable' | 'high' | 'medium' | 'low'
  dueDate: Date
  relatedPersonIds: string[]
  status: 'pending' | 'completed' | 'missed'
  notes: string
}
```

### ExecutionPlan (Concierge output)
```typescript
{
  primaryIntent: string
  secondaryIntent: string | null
  agentsRequired: string[]
  sequence: string
  contextNeeded: string[]
  tone: string
  reasoning: string               // visible in LangSmith trace
}
```

---

## 11. Capstone Criteria Coverage

| Criterion | Implementation |
|---|---|
| RAG | Relationship memory + research KB retrieval via Qdrant |
| RAG Evaluation | RAGAS scoring on research responses — relevance and grounding |
| Multi-agent orchestration | 5 agents, dynamic ExecutionPlan, peer-delegation, proactive Nudge Agent |
| Tool calling | Web search, calendar read, commitment logging, voice transcription |
| MCP | Telegram Bot API + Google Calendar |
| Memory | Persistent relationship graph via AsyncPostgresSaver + Qdrant |
| Production deployment | AWS App Runner (api + ai) + Vercel (dashboard) |
| Observability | LangSmith — every conversation fully traced, all agent steps visible |
| Frontend | Next.js dashboard + Telegram as primary conversation interface |

---

## 12. The 5-Minute Demo Script

| Time | Action | What It Proves |
|---|---|---|
| 0:00 | Hook — "Your Jira is organised. Your life outside work isn't." | Problem lands in 10 seconds |
| 0:20 | Morning brief arrives on Telegram — one action, radar, flag | Intelligence Agent reasoning visible |
| 1:05 | Natural language commitment added — wedding gift, cultural context applied | Intent detection + cultural weighting |
| 1:50 | Freeform rant — Companion responds with relationship context | Memory-aware conversation |
| 2:50 | Research question — grounded cited plain-language answer | Research Agent + RAG + peer-delegation |
| 3:35 | LangSmith trace — ExecutionPlan, peer-delegation, memory update | Orchestration proven to technical judges |
| 4:05 | Dashboard flash — relationship graph, commitments calendar, digest | Professional product feel |
| 4:25 | Close — "The people who matter don't have a backlog. But they do have a deadline." | Emotional close that stays in the room |

---

## 13. Launch Readiness Checklist

**Agents**
- [ ] Concierge Agent produces dynamic ExecutionPlan via LLM reasoning (not if/else)
- [ ] Memory Agent updates relationship graph on every relevant message
- [ ] Intelligence Agent generates daily brief from calendar + relationship graph
- [ ] Companion Agent maintains warm context-aware conversation
- [ ] Research Agent returns grounded cited answers via web search + RAG
- [ ] Nudge Agent fires proactively without user trigger (max 2/day)
- [ ] Quality loop scores and revises responses below threshold

**Interface**
- [ ] Telegram bot live and responding in production
- [ ] Intent detection working on freeform natural language
- [ ] Confirmation pattern working before state changes
- [ ] Daily brief delivered at configured morning time
- [ ] Proactive nudges firing correctly
- [ ] All agent responses feel warm and context-aware — not generic

**Dashboard**
- [ ] Signup and Telegram connect flow working end-to-end
- [ ] People setup — add, edit, relationship type, priority
- [ ] Commitments calendar rendering
- [ ] Weekly digest rendering with relationship health
- [ ] Google Calendar connected via MCP

**Infrastructure**
- [ ] AWS App Runner deployed — api and ai services
- [ ] Vercel dashboard deployed
- [ ] LangSmith tracing live — every conversation traced
- [ ] GitHub Actions CI/CD path-filtered per service
- [ ] Terraform IaC committed and applied

**Quality**
- [ ] RAGAS evaluation running on research responses
- [ ] Demo rehearsed end-to-end under 5 minutes
- [ ] No localhost — everything production URLs

---

## 14. Success Metrics (Demo Day)

| Metric | Target |
|---|---|
| Daily brief generated correctly | 100% — zero missed mornings |
| Intent detection accuracy | > 85% correct routing without clarification |
| Research response RAGAS score | > 0.80 relevance and grounding |
| LangSmith trace completeness | Every conversation fully traced |
| Proactive nudge delivery | 100% — zero missed scheduled nudges |
| Demo runs clean | End-to-end under 5 minutes, zero failures |

---

## 15. Out of Scope (Capstone)

- WhatsApp interface (Telegram only)
- Billing and payments
- Native mobile app
- Multi-language support
- Open source release (post-capstone decision)
- Employer wellness positioning (post-validation)

---

*PRD v2.0 — SocialOrbit. Renamed from TheFamilyMan. Relationship graph expanded beyond family. Target user broadened to all busy adult professionals. Scope locked. Build starts now.*
