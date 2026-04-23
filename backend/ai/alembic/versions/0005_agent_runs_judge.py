"""agent_runs judge columns

Revision ID: 0005
Revises: 0004
Create Date: 2026-04-23

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("agent_runs", sa.Column("judge_score", sa.Numeric(5, 4), nullable=True))
    op.add_column("agent_runs", sa.Column("judge_feedback", sa.Text(), nullable=True))
    op.add_column(
        "agent_runs",
        sa.Column("judge_payload", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("agent_runs", "judge_payload")
    op.drop_column("agent_runs", "judge_feedback")
    op.drop_column("agent_runs", "judge_score")
