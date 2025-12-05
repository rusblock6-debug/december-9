"""add indexes

Revision ID: 20251123_000005
Revises: 20241122_000004
Create Date: 2025-11-23 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '20251123_000005'
down_revision: Union[str, None] = '20241122_000004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Indexes for Objects
    op.create_index(op.f('ix_objects_parent_id'), 'objects', ['parent_id'], unique=False)
    op.create_index(op.f('ix_objects_sort_index'), 'objects', ['sort_index'], unique=False)
    
    # Indexes for Tasks
    op.create_index(op.f('ix_tasks_project_object_id'), 'tasks', ['project_object_id'], unique=False)
    op.create_index(op.f('ix_tasks_parent_task_id'), 'tasks', ['parent_task_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_tasks_parent_task_id'), table_name='tasks')
    op.drop_index(op.f('ix_tasks_project_object_id'), table_name='tasks')
    op.drop_index(op.f('ix_objects_sort_index'), table_name='objects')
    op.drop_index(op.f('ix_objects_parent_id'), table_name='objects')
