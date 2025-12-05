from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import ForeignKey, String, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.db.base import Base

if TYPE_CHECKING:
    from .object import ProjectObject


class Scheme(Base):
    """Independent technological scheme not tied to a specific object."""
    __tablename__ = "schemes"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)
    nodes: Mapped[list[dict]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    edges: Mapped[list[dict]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), onupdate=func.now()
    )


class ObjectScheme(Base):
    """Legacy object-bound scheme. Kept for backward compatibility."""
    __tablename__ = "object_schemes"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    object_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("objects.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    nodes: Mapped[list[dict]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    edges: Mapped[list[dict]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    project_object: Mapped["ProjectObject"] = relationship("ProjectObject")


