"""Authorization helpers and role bootstrap logic."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from sqlalchemy.orm import Session

from app.models import Role
from app.models.enums import PermissionCode, SystemRole
from app.repositories import PermissionRepository, RoleRepository, UserRepository


DEFAULT_PERMISSION_DESCRIPTIONS: dict[PermissionCode, tuple[str | None, bool]] = {
    PermissionCode.READ: ("Просмотр объектов и истории", False),
    PermissionCode.WRITE: ("Создание и изменение объектов", False),
    PermissionCode.DELETE: ("Удаление объектов", False),
}

ROLE_PERMISSION_MATRIX: dict[SystemRole, set[PermissionCode]] = {
    SystemRole.OPERATOR: {
        PermissionCode.READ,
        PermissionCode.WRITE,
    },
    SystemRole.SUPERVISOR: {
        PermissionCode.READ,
        PermissionCode.WRITE,
        PermissionCode.DELETE,
    },
    SystemRole.ADMIN: {
        PermissionCode.READ,
        PermissionCode.WRITE,
        PermissionCode.DELETE,
    },
}


@dataclass
class AuthorizationService:
    """Provides helpers for permission checks and bootstrap."""

    session: Session

    def __post_init__(self) -> None:
        self.user_repo = UserRepository(self.session)
        self.role_repo = RoleRepository(self.session)
        self.permission_repo = PermissionRepository(self.session)

    def ensure_seed_roles(self) -> None:
        """Ensure default permissions and roles exist in the database."""

        for code, (description, _) in DEFAULT_PERMISSION_DESCRIPTIONS.items():
            self.permission_repo.ensure(
                code=code,
                description=description,
            )

        # Ensure permissions are persisted before assigning to roles
        self.session.flush()

        for system_role, permissions in ROLE_PERMISSION_MATRIX.items():
            role = self.role_repo.get_by_system_role(system_role)
            if role is None:
                role = self.role_repo.add(
                    Role(
                        name=system_role.value,
                        label=system_role.name.title(),
                        system_default=system_role,
                    )
                )
            self.role_repo.attach_permissions(role, permissions)

    def user_permissions(self, user_id) -> set[PermissionCode]:
        user = self.user_repo.get(user_id)
        if user is None:
            return set()
        return {permission.code for role in user.roles for permission in role.permissions}

    def user_can(self, user_id, permission: PermissionCode) -> bool:
        return permission in self.user_permissions(user_id)



