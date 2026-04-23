"""people aum risk life_event_notes

Revision ID: 0006
Revises: 0005
Create Date: 2026-04-23

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("people", sa.Column("aum_usd", sa.Numeric(14, 2), nullable=True))
    op.add_column("people", sa.Column("risk_level", sa.String(16), nullable=True))
    op.add_column("people", sa.Column("life_event_notes", sa.Text(), nullable=True))
    op.create_index("ix_people_user_risk", "people", ["user_id", "risk_level"])


def downgrade() -> None:
    op.drop_index("ix_people_user_risk", table_name="people")
    op.drop_column("people", "life_event_notes")
    op.drop_column("people", "risk_level")
    op.drop_column("people", "aum_usd")
