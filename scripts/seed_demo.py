"""Seed a demo user, people, and commitments (run after migrations).

Run from repo root: ``cd backend/ai && PYTHONPATH=src uv run python ../../scripts/seed_demo.py``
(or ``make seed``).
"""

from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import secrets
import uuid

from argon2 import PasswordHasher
from sqlalchemy import select

from db.models import Commitment, Person, User, UserSettings
from db.session import get_session_factory

ph = PasswordHasher()


async def run(*, email: str, password: str) -> None:
    async with get_session_factory()() as session:
        r = await session.execute(select(User).where(User.email == email))
        if r.scalar_one_or_none():
            print(f"user exists: {email}")
            return
        user = User(email=email, password_hash=ph.hash(password))
        session.add(user)
        await session.flush()
        session.add(UserSettings(user_id=user.id))
        people_specs = [
            ("Alex Kim", "friend", 10),
            ("Jordan Lee", "colleague", 21),
            ("Sam Rivera", "family", 7),
        ]
        pids: list[uuid.UUID] = []
        for name, rel, cadence_days in people_specs:
            p = Person(
                user_id=user.id,
                name=name,
                relationship_type=rel,
                contact_cadence_days=cadence_days,
                last_contact_date=dt.date.today() - dt.timedelta(days=cadence_days + 3),
                notes=f"Demo seed — check in on {name.split()[0]}.",
            )
            session.add(p)
            await session.flush()
            pids.append(p.id)
        session.add(
            Commitment(
                user_id=user.id,
                title="Schedule coffee with Alex",
                type="personal",
                priority="high",
                due_date=dt.date.today() + dt.timedelta(days=3),
                related_person_ids=[pids[0]],
            )
        )
        session.add(
            Commitment(
                user_id=user.id,
                title="Follow up on project sync",
                type="personal",
                priority="medium",
                due_date=dt.date.today() + dt.timedelta(days=7),
                related_person_ids=[pids[1]] if len(pids) > 1 else None,
            )
        )
        await session.commit()
        print(f"seeded user {email} id={user.id}")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--email", default="demo@cadence.local")
    p.add_argument("--password", default=secrets.token_urlsafe(12))
    args = p.parse_args()
    asyncio.run(run(email=args.email, password=args.password))
    print("done — save the password if auto-generated.")


if __name__ == "__main__":
    main()
