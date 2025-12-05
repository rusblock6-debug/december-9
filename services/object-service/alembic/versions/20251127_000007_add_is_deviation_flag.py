"""Add is_deviation flag and extend status column for new enum values

Revision ID: 20251127_000007
Revises: 20251126_000006
Create Date: 2025-11-27

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '20251127_000007'
down_revision: Union[str, None] = '20251126_000006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Extend status column size for new enum values (INSUFFICIENT_DATA = 17 chars)
    # Old enum values: COMPLETED, DELAYED, WATCH, IN_PROGRESS (max 11 chars)
    # New enum values: COMPLETED, IN_PROGRESS, NOT_STARTED, INSUFFICIENT_DATA (max 17 chars)
    # Using raw SQL because op.alter_column doesn't work reliably for varchar length changes
    op.execute("ALTER TABLE objects ALTER COLUMN status TYPE varchar(20)")
    op.execute("ALTER TABLE tasks ALTER COLUMN status TYPE varchar(20)")
    
    # Migrate old status values to new ones
    op.execute("UPDATE objects SET status = 'not_started' WHERE status = 'watch'")
    op.execute("UPDATE objects SET status = 'in_progress' WHERE status = 'delayed'")
    op.execute("UPDATE tasks SET status = 'not_started' WHERE status = 'watch'")
    op.execute("UPDATE tasks SET status = 'in_progress' WHERE status = 'delayed'")
    
    # Add is_deviation column to objects table
    op.add_column('objects', sa.Column('is_deviation', sa.Boolean(), nullable=False, server_default=sa.text('false')))
    
    # Add is_deviation column to tasks table
    op.add_column('tasks', sa.Column('is_deviation', sa.Boolean(), nullable=False, server_default=sa.text('false')))


def downgrade() -> None:
    op.drop_column('tasks', 'is_deviation')
    op.drop_column('objects', 'is_deviation')
    
    # Migrate status values back (best effort)
    op.execute("UPDATE objects SET status = 'watch' WHERE status = 'not_started'")
    op.execute("UPDATE objects SET status = 'delayed' WHERE status IN ('deviation', 'insufficient_data')")
    op.execute("UPDATE tasks SET status = 'watch' WHERE status = 'not_started'")
    op.execute("UPDATE tasks SET status = 'delayed' WHERE status IN ('deviation', 'insufficient_data')")
    
    op.execute("ALTER TABLE objects ALTER COLUMN status TYPE varchar(11)")
    op.execute("ALTER TABLE tasks ALTER COLUMN status TYPE varchar(11)")

