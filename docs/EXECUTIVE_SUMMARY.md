# Cadence — Executive Summary

**Version:** 1.0
**Date:** 2026-04-24
**Owner:** David Inyang-Etoh (Veroliq)

---

## The Problem

A financial advisor managing 100 client relationships earns their living from those relationships. Their AUM is their revenue. Their biggest competitive threat is not a better product — it is a competitor who was more present.

The failure mode is invisible until it is irreversible:

- A client hasn't heard from their advisor in 127 days. A competing advisor called three weeks ago. The assets move quietly.
- An advisor promised to send research six weeks ago. The client remembers. The advisor forgot. Trust erodes on the silence.
- A client's daughter started university. Tuition planning is a natural conversation. The advisor doesn't know. The meeting never happens.
- A client mentioned their business might sell. Three months later it did. The advisor didn't call. Someone else handled the $4M in proceeds.

**None of this shows up in a CRM.** CRMs store data. They don't reason. They don't know that 127 days of silence plus a life event plus a competitor call is a client about to leave.

---

## The Solution

Cadence is a relationship revenue protection system. It maintains a living intelligence layer across the advisor's entire book of business.

**What it does:**

- Ingests every advisor interaction — voice notes, calendar meetings, email threads — and builds a relationship graph with full context: what was discussed, what was promised, what life events matter, how long since meaningful contact, what the revenue risk is today.
- Every morning it delivers a brief: exactly three items. The highest-risk relationship that needs attention. What's approaching that needs preparation. What commitment is overdue and becoming a trust problem.
- Throughout the day, advisors can ask it anything about a client, log a call with a 90-second voice note, or get help preparing for a difficult conversation.
- When something needs attention and the advisor hasn't acted, Cadence reaches out proactively — not a reminder, a specific contextual intervention grounded in the actual relationship.

**What it is not:** A replacement for the advisor's CRM. Advisors keep their CRM for compliance. They use Cadence to protect revenue.

---

## The ROI Calculation

An independent RIA earning 0.8–1.0% annually on AUM:

- One retained $1.5M client = **$12,000–15,000/year**
- One retained $3M client = **$24,000–30,000/year**

Cadence doesn't need to save many relationships to pay for itself. It needs to save one.

---

## How It Works

Five specialised AI agents collaborate across every advisor interaction:

| Agent | Role |
|---|---|
| **Concierge** | Reads every message and dynamically plans which agents to involve — no hardcoded routing |
| **Memory** | Maintains the relationship graph; extracts people, promises, and life events from every interaction |
| **Intelligence** | Generates the daily brief — three highest-priority actions, grounded in the full book of business |
| **Companion** | Answers questions, logs interactions, and helps prepare for conversations in real time |
| **Nudge** | Delivers proactive, contextual alerts when relationships need attention |

The system runs on a multi-agent orchestration framework (LangGraph), a relationship graph stored in PostgreSQL with vector search, and OpenAI language models. Every response is quality-scored before delivery and evaluated by an independent AI judge for helpfulness, empathy, groundedness, and safety.

---

## Target User

**Independent financial advisor (RIA)**

- Managing $10M–$200M AUM across 60–150 client relationships
- Left a wirehouse to go independent — owns their client relationships personally
- Already paying for a CRM they use inconsistently
- Earns 0.8–1.0% annually on AUM — knows exactly what a lost client costs

**Adjacent verticals (post-capstone):** Commercial insurance brokers, executive search consultants, commercial real estate brokers, SaaS account executives — all relationship-revenue businesses with the same failure mode.

---

## Delivery Channels

- **Web dashboard** — book health overview, people, commitments, daily brief, inbox chat
- **Telegram** — mobile-first access; voice note logging; proactive nudges delivered as messages

---

## Technical Differentiation

- **Proactive, not reactive** — the system acts on schedule without user trigger; CRMs wait to be queried
- **Context-grounded** — every recommendation is grounded in actual relationship data, not generic advice
- **Quality-gated** — responses are self-scored before delivery; a retry loop revises low-quality answers
- **Evaluated** — two CI-gated evaluation suites (RAGAS + agent-as-a-judge) block deployment below quality thresholds
- **Cost-controlled** — per-user daily cost caps enforced in real time; actual LLM spend tracked per run

---

## Status

**Capstone build — target demo: April 2026**

Full engineering specification: [`SYSTEM_DESIGN.md`](SYSTEM_DESIGN.md)
Full product specification: [`PRD.md`](PRD.md)
