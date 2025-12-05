"""Repository exports for the auth service."""

from .role_repository import PermissionRepository, RoleRepository
from .user_repository import UserRepository

__all__ = [
    "UserRepository",
    "RoleRepository",
    "PermissionRepository",
]
