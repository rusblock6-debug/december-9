"""Pydantic schemas for dashboard surfaces and geometries."""

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.enums import MapAssetType


class DashboardSurfaceBase(BaseModel):
    level: int = Field(ge=0, le=3)
    name: str = Field(max_length=255)
    asset_type: MapAssetType
    asset_uri: str = Field(max_length=500)
    thumbnail_uri: str | None = Field(default=None, max_length=500)
    width: float | None = Field(default=None, gt=0)
    height: float | None = Field(default=None, gt=0)
    attributes: dict | None = None


class DashboardSurfaceCreate(DashboardSurfaceBase):
    pass


class DashboardSurfaceUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=255)
    level: int | None = Field(default=None, ge=0, le=3)
    asset_type: MapAssetType | None = None
    asset_uri: str | None = Field(default=None, max_length=500)
    thumbnail_uri: str | None = Field(default=None, max_length=500)
    width: float | None = Field(default=None, gt=0)
    height: float | None = Field(default=None, gt=0)
    attributes: dict | None = None


class DashboardSurfaceRead(DashboardSurfaceBase):
    id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ObjectGeometryBase(BaseModel):
    surface_id: uuid.UUID
    geometry: dict
    hotspot_metadata: dict | None = None
    display_order: int = 0


class ObjectGeometryCreate(ObjectGeometryBase):
    object_id: uuid.UUID


class ObjectGeometryRead(ObjectGeometryBase):
    id: int
    object_id: uuid.UUID

    class Config:
        from_attributes = True

