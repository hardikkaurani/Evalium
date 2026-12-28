"""add evaluation_runs.total_cost_usd and provider_metadata.cost_usd

Revision ID: l8e9f0a1b2c3
Revises: k7d8e9f0a1b2
Create Date: 2026-12-20 18:30:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "l8e9f0a1b2c3"
down_revision: Union[str, Sequence[str], None] = "k7d8e9f0a1b2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COST_COLUMNS: tuple[tuple[str, str], ...] = (
    ("evaluation_runs", "total_cost_usd"),
    ("provider_metadata", "cost_usd"),
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    for table_name, column_name in COST_COLUMNS:
        if not inspector.has_table(table_name):
            continue
        existing_columns = {col["name"] for col in inspector.get_columns(table_name)}
        if column_name not in existing_columns:
            op.add_column(
                table_name,
                sa.Column(column_name, sa.Float(), nullable=True),
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    for table_name, column_name in reversed(COST_COLUMNS):
        if not inspector.has_table(table_name):
            continue
        existing_columns = {col["name"] for col in inspector.get_columns(table_name)}
        if column_name in existing_columns:
            op.drop_column(table_name, column_name)
