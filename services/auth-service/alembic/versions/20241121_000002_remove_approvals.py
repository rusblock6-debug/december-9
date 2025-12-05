"""Remove approval tables

Revision ID: 20241121_000002
Revises: 20241105_000001
Create Date: 2025-11-21
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op


revision = "20241121_000002"
down_revision = "20241105_000001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_table("approval_requests")
    op.drop_column("permissions", "requires_approval")
    
    # Also remove 'approve' permission from permission codes if possible, 
    # but deleting enum values in Alembic is tricky. 
    # For now we just drop the table and column.


def downgrade() -> None:
    # Restore column first
    op.add_column(
        "permissions",
        sa.Column(
            "requires_approval",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )

    # Restore table
    op.create_table(
        "approval_requests",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "entity_type",
            sa.Enum("object", "user", "other", name="approvalentity", native_enum=False),
            nullable=False,
        ),
        sa.Column("entity_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "action",
            sa.Enum("delete", name="approvalaction", native_enum=False),
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.Enum("pending", "approved", "rejected", name="approvalstatus", native_enum=False),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("reason", sa.String(length=500)),
        sa.Column("payload", sa.dialects.postgresql.JSONB(astext_type=sa.Text())),
        sa.Column(
            "requested_by_id",
            sa.dialects.postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "decided_by_id",
            sa.dialects.postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
        ),
        sa.Column(
            "requested_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("decided_at", sa.DateTime(timezone=True)),
    )

