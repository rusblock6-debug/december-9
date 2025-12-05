"""Enumerations used across auth service models."""

from enum import StrEnum


class SystemRole(StrEnum):
    OPERATOR = "operator"
    SUPERVISOR = "supervisor"
    ADMIN = "admin"


class PermissionCode(StrEnum):
    READ = "READ"
    WRITE = "WRITE"
    DELETE = "DELETE"

