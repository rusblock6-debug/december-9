"""Add import history tables

Revision ID: 20251202_000008
Revises: 20251127_000007_add_is_deviation_flag
Create Date: 2025-12-02

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '20251202_000008'
down_revision = '20251127_000007'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Create import_history table
    op.create_table(
        'import_history',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('filename', sa.String(500), nullable=False),
        sa.Column('user_email', sa.String(255), nullable=True),
        sa.Column('started_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('status', sa.String(50), nullable=False, server_default='pending'),
        sa.Column('summary_stats', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('error_message', sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    
    # Create index on started_at for efficient querying of recent imports
    op.create_index('ix_import_history_started_at', 'import_history', ['started_at'], unique=False)
    
    # Create import_change_log table
    op.create_table(
        'import_change_log',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('import_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('entity_type', sa.String(50), nullable=False),
        sa.Column('entity_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('entity_path', sa.String(2000), nullable=False),
        sa.Column('entity_name', sa.String(1000), nullable=False),
        sa.Column('entity_level', sa.Integer(), nullable=False),
        sa.Column('change_type', sa.String(50), nullable=False),
        sa.Column('old_values', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('new_values', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('changed_fields', postgresql.ARRAY(sa.String()), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(['import_id'], ['import_history.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    
    # Create indexes for efficient querying
    op.create_index('ix_import_change_log_import_id', 'import_change_log', ['import_id'], unique=False)
    op.create_index('ix_import_change_log_entity_type', 'import_change_log', ['entity_type'], unique=False)
    op.create_index('ix_import_change_log_change_type', 'import_change_log', ['change_type'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_import_change_log_change_type', table_name='import_change_log')
    op.drop_index('ix_import_change_log_entity_type', table_name='import_change_log')
    op.drop_index('ix_import_change_log_import_id', table_name='import_change_log')
    op.drop_table('import_change_log')
    
    op.drop_index('ix_import_history_started_at', table_name='import_history')
    op.drop_table('import_history')

