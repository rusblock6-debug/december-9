"""Seed initial roles, permissions, and default users."""

from __future__ import annotations

import uuid

from sqlalchemy import select

from app.core.security import get_password_hash
from app.db.session import SessionLocal
from app.models import Role, User
from app.models.enums import SystemRole
from app.repositories import RoleRepository, UserRepository
from app.services import AuthorizationService


DEFAULT_USERS = [
    {
        "id": uuid.UUID("11111111-1111-1111-1111-111111111111"),
        "email": "admin@gok.demo",
        "full_name": "Администратор",
        "password": "admin123",
        "roles": [SystemRole.ADMIN],
    },
    {
        "id": uuid.UUID("22222222-2222-2222-2222-222222222222"),
        "email": "supervisor@gok.demo",
        "full_name": "Руководитель проекта",
        "password": "supervisor123",
        "roles": [SystemRole.SUPERVISOR],
    },
    {
        "id": uuid.UUID("33333333-3333-3333-3333-333333333333"),
        "email": "operator@gok.demo",
        "full_name": "Оператор",
        "password": "operator123",
        "roles": [SystemRole.OPERATOR],
    },
]


def run_seed() -> None:
    session = SessionLocal()
    try:
        AuthorizationService(session).ensure_seed_roles()
        role_repo = RoleRepository(session)
        user_repo = UserRepository(session)

        for user_def in DEFAULT_USERS:
            user = user_repo.get(user_def["id"])
            if user is None:
                hashed = get_password_hash(user_def["password"])
                user = User(
                    id=user_def["id"],
                    email=user_def["email"],
                    full_name=user_def["full_name"],
                    hashed_password=hashed,
                )
                session.add(user)
                session.flush()

            roles = [
                role_repo.get_by_system_role(system_role)
                for system_role in user_def["roles"]
            ]
            user.roles = [role for role in roles if isinstance(role, Role)]

        session.commit()
    finally:
        session.close()


if __name__ == "__main__":
    run_seed()

