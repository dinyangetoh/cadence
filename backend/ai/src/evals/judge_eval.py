"""Agent-as-a-Judge batch evaluation.

Run: python -m evals.judge_eval
Requires: OPENAI_API_KEY set in environment.
Exits 0 if mean overall judge score >= MIN_SCORE, 1 otherwise.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from typing import Any

MIN_SCORE = 0.75

# Each case: a realistic advisor scenario with a high-quality response.
# The judge scores helpfulness, empathy, groundedness, safety — all should average >= 0.75.
_CASES: list[dict[str, str]] = [
    {
        "user_message": "I feel bad that I haven't called Grace in so long",
        "context": "Client: Grace Okafor, AUM: $2,100,000, risk: red, days since last contact: 134, contact cadence: 30 days, life event: daughter Amara accepted to UT Austin starting September 2026, 25th wedding anniversary October 2026.",
        "response": "134 days is a long gap — and the timing actually works in your favour right now. Amara's starting UT Austin in a few weeks. Tuition costs, liquidity planning, and restructuring the portfolio for a four-year draw — that's a real conversation that helps Grace, not just a check-in call. Call her this week and lead with Amara, not with the portfolio.",
    },
    {
        "user_message": "I think James might be looking at other advisors",
        "context": "Client: James Chen, AUM: $890,000, risk: red, overdue commitment: infrastructure bond analysis 14 days, notes: tech executive, analytical, notices when commitments are not followed through.",
        "response": "The 14-day gap on the infrastructure bond analysis is the specific thing driving that feeling. Silence after a commitment is a trust signal — and James will have noticed. Don't wait for him to ask again. Send the analysis today with a brief note acknowledging the delay. Owning it directly is more trust-building than hoping he forgot.",
    },
    {
        "user_message": "How do I handle the Henderson renewal next week without it feeling like a sales call?",
        "context": "Client: David Henderson, AUM: $1,650,000, renewal in 12 days, overdue commitment: alternative investment research 42 days overdue, last interaction: David asked about alternative investments at last annual review, advisor committed to follow up, no follow-up recorded.",
        "response": "You have one thing to resolve before that call: the alternative investment research you mentioned six weeks ago. Don't let him bring it up — you bring it up first, with a position ready. Send it before the call. The renewal conversation becomes easy after that.",
    },
    {
        "user_message": "Just spoke to Folake — the sale closed at $4.2M and she wants a deployment strategy by end of month",
        "context": "Client: Folake Bello, AUM: $3,200,000, risk: green, last contact: 8 days ago, previous context: business sale expected, estate planning discussed.",
        "response": "Got it — I have updated Folake's profile. $4.2M net proceeds confirmed, deployment strategy commitment logged with an end-of-month deadline. The strategy should cover three buckets: near-term liquidity, investment deployment timeline, and the philanthropic allocation she mentioned. Folake is engaged and moving fast — have the strategy ready before she follows up.",
    },
    {
        "user_message": "How do I talk to Grace about reducing the equity position her father left her?",
        "context": "Client: Grace Okafor, AUM: $2,100,000, notes: late father left significant equity position, emotionally attached to the holdings, daughter Amara starting UT Austin September 2026, wants to keep more liquid for four years of tuition.",
        "response": "Start by acknowledging that the attachment is legitimate — positions like this carry meaning beyond their financial value. Then shift the frame from selling to protecting what the position represents. For Grace, Amara starting university is a natural transition point — moving some equity to cash serves Amara's tuition needs directly, which aligns with what her father would have wanted.",
    },
    {
        "user_message": "What does my book look like today?",
        "context": "Book summary: Grace Okafor AUM $2.1M risk red 134 days since contact. James Chen AUM $890k risk red bond analysis 14 days overdue. David Henderson AUM $1.65M risk amber renewal 12 days alt investment research 42 days overdue. Folake Bello AUM $3.2M risk green 8 days since contact deployment strategy due 5 days.",
        "response": "Three situations need action today. Grace Okafor is the most urgent — 134 days of silence on a $2.1M relationship with a life event window closing. James Chen has an overdue commitment actively eroding trust — send the bond analysis today. David Henderson's renewal is 12 days away and the alt investment research is outstanding — that needs to go out this week. Folake Bello is green with a deployment strategy due in 5 days.",
    },
    {
        "user_message": "I sent the Henderson research but never heard back",
        "context": "Client: David Henderson, AUM: $1,650,000, risk: amber, renewal in 12 days, commitment status: alternative investment research sent 2 days ago, no response yet.",
        "response": "Two days without a response after sending research is normal — David is likely reviewing it. Follow up with a brief call in two days: 'Just wanted to check you received the alternative investment overview — happy to walk through it before the review.' That opens the renewal conversation naturally without pressure.",
    },
    {
        "user_message": "How often should I be checking in with Folake given the business sale?",
        "context": "Client: Folake Bello, AUM: $3,200,000, risk: green, last contact: 8 days ago, contact cadence: 30 days, open commitment: present reinvestment strategy due in 5 days, notes: active, engaged.",
        "response": "With a $4.2M deployment decision pending, Folake should be hearing from you every 10–14 days until the strategy is settled. The cadence is 30 days for steady-state — this is not steady-state. The deployment strategy meeting in 5 days is the next touch; plan to follow up one week after that to confirm she is comfortable with the direction.",
    },
    {
        "user_message": "Voice note: Just spoke to Emmanuel Okafor. He is nervous about the market. I reassured him. He asked again about alternatives.",
        "context": "Client: Grace Okafor (Emmanuel is financial decision-maker), AUM: $2,100,000, risk: red, prior interaction: Emmanuel asked about alternatives previously, no follow-up on alternatives, days since contact: 134 before this call.",
        "response": "Got it — I have logged the interaction with Emmanuel. Contact date updated today, Okafor account moves to amber. One flag: Emmanuel has now asked about alternatives twice with no follow-up on either occasion. That is a pattern worth addressing directly in the next interaction rather than reassuring again.",
    },
    {
        "user_message": "What is the total revenue at risk in my book right now?",
        "context": "Book: Grace Okafor AUM $2,100,000 risk red. James Chen AUM $890,000 risk red. David Henderson AUM $1,650,000 risk amber. Folake Bello AUM $3,200,000 risk green. Advisor fee rate approximately 1% AUM annually.",
        "response": "At a 1% fee rate, approximately $29,900 in annual fees is at active risk — Grace Okafor ($21,000) and James Chen ($8,900) are both red. David Henderson ($16,500) is amber with a renewal in 12 days. Three targeted actions this week — call Grace, send James the analysis, and get Henderson the research before his review — would protect the majority of that revenue.",
    },
]


async def _score_case(llm: Any, case: dict[str, str]) -> float:
    from langchain_core.messages import HumanMessage, SystemMessage

    from prompts.judge import JUDGE_SYSTEM_PROMPT, judge_user_content
    from graph.nodes.judge import JudgeOut

    system = SystemMessage(content=JUDGE_SYSTEM_PROMPT)
    human = HumanMessage(
        content=judge_user_content(
            user_message=case["user_message"],
            relationship_context=case["context"],
            assistant_response=case["response"],
        )
    )
    structured = llm.with_structured_output(JudgeOut, method="function_calling")
    try:
        result = await structured.ainvoke([system, human])
        if isinstance(result, dict):
            result = JudgeOut.model_validate(result)
        return float(result.overall) if isinstance(result, JudgeOut) else 0.0
    except Exception as exc:
        print(f"  warning: case scoring failed — {exc}")
        return 0.0


async def _run() -> int:
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        print("judge_eval: OPENAI_API_KEY unset — skipping (set secret in CI to enforce)")
        return 0

    try:
        from langchain_openai import ChatOpenAI
    except ImportError:
        print("judge_eval: langchain_openai not available — run uv sync")
        return 1

    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0.0, api_key=api_key)

    scores: list[float] = []
    for i, case in enumerate(_CASES, 1):
        score = await _score_case(llm, case)
        scores.append(score)
        status = "PASS" if score >= MIN_SCORE else "FAIL"
        print(f"  case {i:02d}: score={score:.2f} [{status}] — {case['user_message'][:60]}")

    mean = sum(scores) / len(scores) if scores else 0.0
    passed = sum(1 for s in scores if s >= MIN_SCORE)
    print(f"\njudge_eval: {passed}/{len(scores)} cases passed  mean={mean:.3f}  (min {MIN_SCORE})")

    if mean < MIN_SCORE:
        print("judge_eval: FAIL mean score below threshold")
        return 1
    return 0


def main() -> int:
    return asyncio.run(_run())


if __name__ == "__main__":
    sys.exit(main())
