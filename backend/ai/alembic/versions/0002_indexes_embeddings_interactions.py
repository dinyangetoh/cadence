""" btree indexes for people graph queries

Revision ID: 0002
Revises: 0001
Create Date: 2026-04-21

"""

from typing import Sequence, Union

from alembic import op

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index("ix_embeddings_user_id", "embeddings", ["user_id"], unique=False)
    op.create_index("ix_embeddings_user_source", "embeddings", ["user_id", "source_type"], unique=False)
    op.create_index("ix_interactions_user_occurred", "interactions", ["user_id", "occurred_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_interactions_user_occurred", table_name="interactions")
    op.drop_index("ix_embeddings_user_source", table_name="embeddings")
    op.drop_index("ix_embeddings_user_id", table_name="embeddings")
