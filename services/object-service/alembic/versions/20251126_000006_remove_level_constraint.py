"""remove level constraint to support N levels

Revision ID: 20251126_000006
Revises: 20251123_000005
Create Date: 2025-11-26 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '20251126_000006'
down_revision: Union[str, None] = '20251123_000005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Remove the level constraint to support N levels of nesting
    op.drop_constraint('ck_object_level_range', 'objects', type_='check')


def downgrade() -> None:
    # Restore the level constraint (level 0-3 only)
    op.create_check_constraint(
        'ck_object_level_range',
        'objects',
        'level BETWEEN 0 AND 3'
    )

