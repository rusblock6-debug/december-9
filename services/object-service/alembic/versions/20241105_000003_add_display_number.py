"""add display_number

Revision ID: 20241105_000003
Revises: 20241105_000002
Create Date: 2024-11-05 00:00:03

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '20241105_000003'
down_revision = '20241105_000002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('objects', sa.Column('display_number', sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column('objects', 'display_number')





