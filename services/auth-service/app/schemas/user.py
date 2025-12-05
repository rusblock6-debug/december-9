"""Pydantic schemas for user related operations."""

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class UserBase(BaseModel):
    email: EmailStr
    full_name: str | None = Field(default=None, max_length=255)
    is_active: bool = True


class UserCreate(UserBase):
    password: str = Field(min_length=8, max_length=128)
    role_names: list[str] = Field(default_factory=list, alias="roleNames")
    
    class Config:
        populate_by_name = True  # Разрешает использовать и roleNames и role_names


class UserRead(UserBase):
    id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class UserUpdate(BaseModel):
    email: EmailStr | None = None
    full_name: str | None = Field(default=None, max_length=255)
    password: str | None = Field(default=None, min_length=8, max_length=128)
    is_active: bool | None = None
    role_names: list[str] | None = Field(default=None, alias="roleNames")
    
    class Config:
        populate_by_name = True  # Разрешает использовать и roleNames и role_names


class UserWithRoles(UserRead):
    roles: list[str] = Field(default_factory=list)

