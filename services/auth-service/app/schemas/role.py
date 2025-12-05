"""Role and permission schemas."""

import uuid

from pydantic import BaseModel, Field

from app.models.enums import PermissionCode, SystemRole


class PermissionRead(BaseModel):
    code: PermissionCode
    description: str | None = Field(default=None, max_length=255)

    class Config:
        from_attributes = True


class RoleBase(BaseModel):
    name: str = Field(max_length=64)
    label: str = Field(max_length=128)
    description: str | None = Field(default=None, max_length=255)
    system_default: SystemRole | None = None


class RoleCreate(RoleBase):
    permission_codes: list[PermissionCode] = Field(default_factory=list)


class RoleRead(RoleBase):
    id: uuid.UUID
    permissions: list[PermissionRead]

    class Config:
        from_attributes = True

