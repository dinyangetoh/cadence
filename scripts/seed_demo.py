"""Seed demo advisor + 12 clients per Cadence_System_Design_v1.md §15 (run after migrations).

Run: ``cd backend/ai && PYTHONPATH=src uv run python ../../scripts/seed_demo.py``
"""

from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import secrets
from decimal import Decimal
from typing import Any

from argon2 import PasswordHasher
from sqlalchemy import select

from db.models import Commitment, Interaction, Person, User, UserSettings
from db.session import get_session_factory

ph = PasswordHasher()

DEMO_ADVISOR_EMAIL = "michael@demo.cadence.ai"
DEMO_ADVISOR_PASSWORD = "DemoDay2026!"

# Shape mirrors design §15 (four detailed + eight compact).
DEMO_CLIENTS: list[dict[str, Any]] = [
    {
        "name": "Grace Okafor",
        "relationship_type": "client",
        "priority": "high",
        "aum_usd": Decimal("2100000"),
        "risk_level": "red",
        "days_since_contact": 134,
        "life_event_notes": "Daughter Amara accepted to UT Austin, starting September 2026. 25th wedding anniversary October 2026.",
        "notes": "Prefers morning calls. Emmanuel is quieter but is the financial decision-maker.",
        "contact_cadence": 30,
        "open_commitments": [],
        "interaction_history": [
            {
                "days_ago": 134,
                "channel": "phone",
                "summary": "Quarterly portfolio review. Both pleased with performance. Grace mentioned Amara's college applications.",
            },
            {"days_ago": 165, "channel": "email", "summary": "Sent Q3 performance report. Acknowledged with thanks."},
            {
                "days_ago": 190,
                "channel": "phone",
                "summary": "Called to check in after market volatility. Emmanuel asked about alternative investments briefly.",
            },
        ],
    },
    {
        "name": "David Henderson",
        "relationship_type": "client",
        "priority": "high",
        "aum_usd": Decimal("1650000"),
        "risk_level": "amber",
        "days_since_contact": 22,
        "life_event_notes": None,
        "notes": "Annual review in ~12 days. Last year asked about alternative investments; no follow-up logged.",
        "contact_cadence": 60,
        "open_commitments": [
            {"title": "Send alternative investment research to David Henderson", "days_overdue": 42, "priority": "high"},
        ],
        "interaction_history": [
            {
                "days_ago": 22,
                "channel": "phone",
                "summary": "Brief check-in. David mentioned private equity articles. No specific ask.",
            },
            {
                "days_ago": 85,
                "channel": "phone",
                "summary": "Annual review. Asked about alts and reducing equity exposure. Advisor said would follow up.",
            },
        ],
    },
    {
        "name": "James Chen",
        "relationship_type": "client",
        "priority": "high",
        "aum_usd": Decimal("890000"),
        "risk_level": "red",
        "days_since_contact": 18,
        "life_event_notes": None,
        "notes": "Tech executive, vested RSUs. Analytical; notices missed follow-through.",
        "contact_cadence": 45,
        "open_commitments": [
            {"title": "Send infrastructure bond analysis to James Chen", "days_overdue": 14, "priority": "high"},
        ],
        "interaction_history": [
            {
                "days_ago": 18,
                "channel": "phone",
                "summary": "James asked about infrastructure bonds. Advisor committed to sending analysis — not yet sent.",
            },
            {"days_ago": 60, "channel": "email", "summary": "Sent rebalancing recommendation. James approved same day."},
        ],
    },
    {
        "name": "Folake Bello",
        "relationship_type": "client",
        "priority": "high",
        "aum_usd": Decimal("3200000"),
        "risk_level": "green",
        "days_since_contact": 8,
        "life_event_notes": "Recently sold logistics business; $4.2M net proceeds to deploy.",
        "notes": "Active and engaged; wants deployment strategy within two weeks.",
        "contact_cadence": 30,
        "open_commitments": [
            {
                "title": "Present business sale reinvestment strategy to Folake",
                "days_overdue": 0,
                "due_days_away": 5,
                "priority": "high",
            },
        ],
        "interaction_history": [
            {
                "days_ago": 8,
                "channel": "phone",
                "summary": "Business sale closed. $4.2M net proceeds; wants deployment plan and philanthropy allocation.",
            },
            {
                "days_ago": 35,
                "channel": "meeting",
                "summary": "In-person meeting. Discussed sale timeline and estate planning.",
            },
        ],
    },
    {
        "name": "Elena Vasquez",
        "relationship_type": "client",
        "priority": "medium",
        "aum_usd": Decimal("420000"),
        "risk_level": "green",
        "days_since_contact": 5,
        "notes": "Steady saver; prefers email.",
        "contact_cadence": 90,
        "open_commitments": [],
        "interaction_history": [
            {"days_ago": 5, "channel": "email", "summary": "Quarterly statement questions answered."},
            {"days_ago": 95, "channel": "phone", "summary": "Annual check-in; no changes."},
        ],
    },
    {
        "name": "Marcus Webb",
        "relationship_type": "client",
        "priority": "medium",
        "aum_usd": Decimal("780000"),
        "risk_level": "amber",
        "days_since_contact": 40,
        "notes": "Requested fee comparison docs last month — competitor signal.",
        "contact_cadence": 45,
        "open_commitments": [],
        "interaction_history": [
            {"days_ago": 40, "channel": "phone", "summary": "Asked for statements and fee schedule for comparison."},
            {"days_ago": 70, "channel": "email", "summary": "Tax-loss harvesting reminder."},
        ],
    },
    {
        "name": "Sofia Nguyen",
        "relationship_type": "client",
        "priority": "high",
        "aum_usd": Decimal("550000"),
        "risk_level": "green",
        "days_since_contact": 12,
        "life_event_notes": "Referral from Folake; onboarding.",
        "notes": "New relationship; high engagement.",
        "contact_cadence": 30,
        "open_commitments": [],
        "interaction_history": [
            {"days_ago": 12, "channel": "meeting", "summary": "First planning meeting; risk questionnaire complete."},
        ],
    },
    {
        "name": "Robert Osei",
        "relationship_type": "client",
        "priority": "low",
        "aum_usd": Decimal("310000"),
        "risk_level": "green",
        "days_since_contact": 14,
        "notes": "Long-tenure client; low touch.",
        "contact_cadence": 120,
        "open_commitments": [],
        "interaction_history": [
            {"days_ago": 14, "channel": "email", "summary": "Birthday note and market recap."},
        ],
    },
    {
        "name": "Amira Farouk",
        "relationship_type": "client",
        "priority": "medium",
        "aum_usd": Decimal("620000"),
        "risk_level": "amber",
        "days_since_contact": 35,
        "notes": "Physician; volatile schedule.",
        "contact_cadence": 60,
        "open_commitments": [],
        "interaction_history": [
            {"days_ago": 35, "channel": "phone", "summary": "Quick catch-up between shifts."},
        ],
    },
    {
        "name": "Thomas Wright",
        "relationship_type": "client",
        "priority": "medium",
        "aum_usd": Decimal("950000"),
        "risk_level": "green",
        "days_since_contact": 20,
        "notes": "Business owner; liquidity events quarterly.",
        "contact_cadence": 45,
        "open_commitments": [],
        "interaction_history": [
            {"days_ago": 20, "channel": "phone", "summary": "Discussed Q1 distributions."},
        ],
    },
    {
        "name": "Yuki Tanaka",
        "relationship_type": "client",
        "priority": "medium",
        "aum_usd": Decimal("1100000"),
        "risk_level": "green",
        "days_since_contact": 11,
        "notes": "International allocation focus.",
        "contact_cadence": 60,
        "open_commitments": [],
        "interaction_history": [
            {"days_ago": 11, "channel": "video", "summary": "Reviewed international equity tilt."},
        ],
    },
    {
        "name": "Daniel Ortiz",
        "relationship_type": "client",
        "priority": "low",
        "aum_usd": Decimal("275000"),
        "risk_level": "green",
        "days_since_contact": 45,
        "notes": "Set-and-forget 401k rollover client.",
        "contact_cadence": 180,
        "open_commitments": [],
        "interaction_history": [
            {"days_ago": 45, "channel": "email", "summary": "Rebalancing confirmation."},
        ],
    },
]


async def run(*, email: str, password: str) -> None:
    async with get_session_factory()() as session:
        r = await session.execute(select(User).where(User.email == email))
        if r.scalar_one_or_none():
            print(f"user exists: {email}")
            return
        user = User(email=email, password_hash=ph.hash(password))
        session.add(user)
        await session.flush()
        settings = UserSettings(
            user_id=user.id,
            inbox_prefs={"timezone": "America/Chicago", "brief_time": "07:30"},
        )
        session.add(settings)
        today = dt.date.today()
        for spec in DEMO_CLIENTS:
            dsc = int(spec["days_since_contact"])
            p = Person(
                user_id=user.id,
                name=spec["name"],
                relationship_type=spec["relationship_type"],
                priority=spec.get("priority", "medium"),
                contact_cadence_days=int(spec.get("contact_cadence", 30)),
                last_contact_date=today - dt.timedelta(days=dsc),
                aum_usd=spec.get("aum_usd"),
                risk_level=spec.get("risk_level"),
                life_event_notes=spec.get("life_event_notes"),
                notes=spec.get("notes"),
            )
            session.add(p)
            await session.flush()
            for it in spec.get("interaction_history") or []:
                occurred_at = dt.datetime.now(dt.UTC) - dt.timedelta(days=int(it["days_ago"]))
                session.add(
                    Interaction(
                        user_id=user.id,
                        person_id=p.id,
                        channel=it.get("channel", "phone"),
                        summary=it["summary"],
                        occurred_at=occurred_at,
                    )
                )
            for com in spec.get("open_commitments") or []:
                overdue_days = int(com.get("days_overdue", 0))
                due_away = com.get("due_days_away")
                if overdue_days > 0:
                    due = today - dt.timedelta(days=overdue_days)
                elif due_away is not None:
                    due = today + dt.timedelta(days=int(due_away))
                else:
                    due = None
                session.add(
                    Commitment(
                        user_id=user.id,
                        title=com["title"],
                        type="personal",
                        priority=com.get("priority", "medium"),
                        due_date=due,
                        related_person_ids=[p.id],
                        status="open",
                    )
                )
        await session.commit()
        print(f"seeded user {email} id={user.id} with {len(DEMO_CLIENTS)} clients")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--email", default=DEMO_ADVISOR_EMAIL)
    p.add_argument("--password", default=DEMO_ADVISOR_PASSWORD)
    p.add_argument("--random-password", action="store_true", help="Ignore default demo password")
    args = p.parse_args()
    pwd = secrets.token_urlsafe(12) if args.random_password else args.password
    asyncio.run(run(email=args.email, password=pwd))
    if args.random_password:
        print("done — save the generated password.")
    else:
        print("done — using design §15 default password unless --random-password.")


if __name__ == "__main__":
    main()
