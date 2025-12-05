"""Data access helpers for roles and permissions."""

from __future__ import annotations

import uuid
from typing import Iterable, Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Permission, Role
from app.models.enums import PermissionCode, SystemRole


class RoleRepository:
    """Encapsulates role CRUD operations."""

    def __init__(self, session: Session) -> None:
        self.session = session

    def get_by_id(self, role_id: uuid.UUID) -> Role | None:
        stmt = select(Role).where(Role.id == role_id).options(selectinload(Role.permissions))
        result = self.session.execute(stmt)
        return result.scalar_one_or_none()

    def get_by_name(self, name: str) -> Role | None:
        stmt = select(Role).where(Role.name == name).options(selectinload(Role.permissions))
        result = self.session.execute(stmt)
        return result.scalar_one_or_none()

    def get_by_system_role(self, role: SystemRole) -> Role | None:
        stmt = select(Role).where(Role.system_default == role).options(selectinload(Role.permissions))
        result = self.session.execute(stmt)
        return result.scalar_one_or_none()

    def list_all(self) -> Sequence[Role]:
        stmt = select(Role).options(selectinload(Role.permissions))
        result = self.session.execute(stmt)
        return result.scalars().all()

    def list_all_permissions(self) -> Sequence[Permission]:
        stmt = select(Permission)
        result = self.session.execute(stmt)
        return result.scalars().all()

    def create_with_permissions(
        self,
        name: str,
        label: str,
        description: str | None = None,
        permission_codes: list[PermissionCode] | None = None,
    ) -> Role:
        """Create a new role with specified permissions."""
        role = Role(
            name=name,
            label=label,
            description=description,
        )

        if permission_codes:
            stmt = select(Permission).where(Permission.code.in_(permission_codes))
            result = self.session.execute(stmt)
            permissions = result.scalars().all()
            role.permissions = list(permissions)

        self.session.add(role)
        return role

    def delete(self, role: Role) -> None:
        """Delete a role."""
        self.session.delete(role)

    # Legacy methods for backward compatibility
    def get(self, role_id: uuid.UUID) -> Role | None:
        return self.session.get(Role, role_id)

    def list(self) -> Sequence[Role]:
        stmt = select(Role)
        return self.session.scalars(stmt).all()

    def add(self, role: Role) -> Role:
        self.session.add(role)
        return role

    def attach_permissions(
        self, role: Role, codes: Iterable[PermissionCode]
    ) -> Role:
        permissions = self.session.scalars(
            select(Permission).where(Permission.code.in_(list(codes)))
        ).all()
        role.permissions = list(permissions)
        return role


class PermissionRepository:
    """CRUD helper for permissions."""

    def __init__(self, session: Session) -> None:
        self.session = session

    def list(self) -> Sequence[Permission]:
        stmt = select(Permission)
        return self.session.scalars(stmt).all()

    def ensure(
        self,
        *,
        code: PermissionCode,
        description: str | None = None,
    ) -> Permission:
        permission = self.session.get(Permission, code.value)
        if permission is None:
            permission = Permission(
                code=code,
                description=description,
            )
            self.session.add(permission)
        else:
            permission.description = description or permission.description
        return permission


