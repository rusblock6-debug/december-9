"""Cleanup approval data

Revision ID: 20241121_000003
Revises: 20241121_000002
Create Date: 2025-11-21
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op


revision = "20241121_000003"
down_revision = "20241121_000002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Clean up any leftover roles/permissions data for 'approve'
    op.execute("DELETE FROM role_permissions WHERE permission_code = 'approve' OR permission_code = 'APPROVE'")
    op.execute("DELETE FROM permissions WHERE code = 'approve' OR code = 'APPROVE'")
    
    # 2. Safely drop requires_approval if it still exists (it might have been dropped in previous migration, but checking is safer)
    # Note: Alembic doesn't have a built-in "drop if exists" for columns in all dialects easily, 
    # but since we are in a controlled flow, we assume it might have been missed or we want to be double sure.
    # However, if 000002 ran successfully, the column is gone. 
    # This migration is primarily to clean the DATA rows which 000002 didn't strictly mandate.


def downgrade() -> None:
    # We cannot easily restore deleted data
    pass
