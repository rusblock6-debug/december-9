from typing import Any, List, Optional
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, Field


# New independent Scheme schemas
class SchemeBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=1000)


class SchemeCreate(SchemeBase):
    """Schema for creating a new independent scheme."""
    pass


class SchemeUpdatePayload(BaseModel):
    """Schema for updating scheme properties."""
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=1000)
    nodes: Optional[List[dict]] = None
    edges: Optional[List[dict]] = None


class SchemeListItem(SchemeBase):
    """Schema for scheme list item."""
    id: UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class SchemeDetail(SchemeBase):
    """Schema for detailed scheme including nodes and edges."""
    id: UUID
    nodes: List[dict] = Field(default_factory=list)
    edges: List[dict] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Legacy ObjectScheme schemas (kept for backward compatibility)
class SchemeConfig(BaseModel):
    nodes: List[dict] = Field(default_factory=list)
    edges: List[dict] = Field(default_factory=list)


class SchemeRead(SchemeConfig):
    """Legacy object-bound scheme read schema."""
    id: UUID
    object_id: UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class SchemeUpdate(BaseModel):
    """Legacy object-bound scheme update schema."""
    nodes: List[dict]
    edges: List[dict]


