"""uuid primary key server defaults for Prisma dbgenerated alignment

Revision ID: 0008
Revises: 0007
Create Date: 2026-04-23

"""

from typing import Sequence, Union

from alembic import op

revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_UUID_ID_TABLES = (
    "users",
    "people",
    "interactions",
    "commitments",
    "calendar_connections",
    "nudge_log",
    "chat_threads",
    "agent_runs",
    "agent_steps",
    "chat_messages",
    "embeddings",
    "research_kb",
    "telegram_links",
    "daily_briefs",
)


def upgrade() -> None:
    for table in _UUID_ID_TABLES:
        op.execute(f'ALTER TABLE "{table}" ALTER COLUMN id SET DEFAULT gen_random_uuid()')


def downgrade() -> None:
    for table in _UUID_ID_TABLES:
        op.execute(f'ALTER TABLE "{table}" ALTER COLUMN id DROP DEFAULT')
