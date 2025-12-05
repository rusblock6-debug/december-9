"""Initial tables for object service.

Revision ID: 20241105_000002
Revises: 
Create Date: 2025-11-05
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op


revision = "20241105_000002"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "objects",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "parent_id",
            sa.dialects.postgresql.UUID(as_uuid=True),
            sa.ForeignKey("objects.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("path", sa.String(length=255), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("level", sa.Integer(), nullable=False),
        sa.Column("sort_index", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "status",
            sa.Enum(
                "completed",
                "delayed",
                "watch",
                "in_progress",
                name="objectstatus",
                native_enum=False,
            ),
            nullable=False,
        ),
        sa.Column("blocker", sa.Text(), nullable=True),
        sa.Column("contract_end_date", sa.Date(), nullable=True),
        sa.Column("actual_end_date", sa.Date(), nullable=True),
        sa.Column("lead_lag_days", sa.Integer(), nullable=True),
        sa.Column(
            "completion_percentage",
            sa.Numeric(5, 2),
            nullable=False,
            server_default="0",
        ),
        sa.Column("documentation_status", sa.String(length=255), nullable=True),
        sa.Column("documentation_payload", sa.dialects.postgresql.JSONB(), nullable=True),
        sa.Column("history_snapshot", sa.dialects.postgresql.JSONB(), nullable=True),
        sa.Column("attributes", sa.dialects.postgresql.JSONB(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint("parent_id", "name", name="uq_object_parent_name"),
        sa.CheckConstraint("level BETWEEN 0 AND 3", name="ck_object_level_range"),
    )

    op.create_table(
        "dashboard_surfaces",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("level", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column(
            "asset_type",
            sa.Enum("svg", "raster", name="mapassettype", native_enum=False),
            nullable=False,
        ),
        sa.Column("asset_uri", sa.String(length=500), nullable=False),
        sa.Column("thumbnail_uri", sa.String(length=500), nullable=True),
        sa.Column("width", sa.Numeric(10, 2), nullable=True),
        sa.Column("height", sa.Numeric(10, 2), nullable=True),
        sa.Column("attributes", sa.dialects.postgresql.JSONB(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.create_table(
        "object_history",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "object_id",
            sa.dialects.postgresql.UUID(as_uuid=True),
            sa.ForeignKey("objects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "event_type",
            sa.Enum(
                "status_change",
                "blocker_update",
                "progress_update",
                "note",
                name="historyevent",
                native_enum=False,
            ),
            nullable=False,
        ),
        sa.Column("actor_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("actor_label", sa.String(length=255), nullable=True),
        sa.Column("summary", sa.String(length=500), nullable=True),
        sa.Column("payload", sa.dialects.postgresql.JSONB(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.create_table(
        "object_geometries",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "object_id",
            sa.dialects.postgresql.UUID(as_uuid=True),
            sa.ForeignKey("objects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "surface_id",
            sa.dialects.postgresql.UUID(as_uuid=True),
            sa.ForeignKey("dashboard_surfaces.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("geometry", sa.dialects.postgresql.JSONB(), nullable=False),
        sa.Column("hotspot_metadata", sa.dialects.postgresql.JSONB(), nullable=True),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_table("object_geometries")
    op.drop_table("object_history")
    op.drop_table("dashboard_surfaces")
    op.drop_table("objects")

    op.execute("DROP TYPE IF EXISTS historyevent")
    op.execute("DROP TYPE IF EXISTS mapassettype")
    op.execute("DROP TYPE IF EXISTS objectstatus")

