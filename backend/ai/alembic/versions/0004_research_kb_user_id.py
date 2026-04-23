"""add user_id to research_kb for per-user isolation

Revision ID: 0004
Revises: 0003
Create Date: 2026-04-21

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "research_kb",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=True,
        ),
    )
    op.create_index("ix_research_kb_user_id", "research_kb", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_research_kb_user_id", table_name="research_kb")
    op.drop_column("research_kb", "user_id")
