"""change display_number from integer to string

Revision ID: 20251203_000009
Revises: 20251202_000008
Create Date: 2024-12-03

"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "20251203_000009"
down_revision = "20251202_000008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Convert display_number from Integer to String
    # First, alter column type (PostgreSQL specific syntax)
    op.execute("ALTER TABLE objects ALTER COLUMN display_number TYPE VARCHAR(50) USING display_number::text")


def downgrade() -> None:
    # Convert back to Integer (will lose non-integer values)
    op.execute("ALTER TABLE objects ALTER COLUMN display_number TYPE INTEGER USING NULLIF(display_number, '')::integer")

