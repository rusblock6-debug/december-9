"""Data access helpers for users."""

from __future__ import annotations

import uuid
from typing import Iterable, Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.security import get_password_hash
from app.models import Role, User


class UserRepository:
    """Encapsulates common user queries."""

    def __init__(self, session: Session) -> None:
        self.session = session

    def get_by_id(self, user_id: uuid.UUID) -> User | None:
        stmt = select(User).where(User.id == user_id).options(selectinload(User.roles))
        result = self.session.execute(stmt)
        return result.scalar_one_or_none()

    def get_by_email(self, email: str) -> User | None:
        stmt = select(User).where(User.email == email).options(selectinload(User.roles))
        result = self.session.execute(stmt)
        return result.scalar_one_or_none()

    def list_all(self) -> Sequence[User]:
        stmt = select(User).options(selectinload(User.roles))
        result = self.session.execute(stmt)
        return result.scalars().all()

    def create_with_roles(
        self,
        email: str,
        password: str,
        full_name: str | None = None,
        is_active: bool = True,
        role_names: list[str] | None = None,
    ) -> User:
        """Create a new user with specified roles."""
        user = User(
            email=email,
            hashed_password=get_password_hash(password),
            full_name=full_name,
            is_active=is_active,
        )

        if role_names:
            stmt = select(Role).where(Role.name.in_(role_names))
            result = self.session.execute(stmt)
            roles = result.scalars().all()
            user.roles = list(roles)

        self.session.add(user)
        return user

    def update_user_roles(self, user: User, role_names: list[str]) -> User:
        """Update user's roles."""
        stmt = select(Role).where(Role.name.in_(role_names))
        result = self.session.execute(stmt)
        roles = result.scalars().all()
        user.roles = list(roles)
        return user

    def delete(self, user: User) -> None:
        """Delete a user."""
        self.session.delete(user)

    # Legacy methods for backward compatibility
    def get(self, user_id: uuid.UUID) -> User | None:
        return self.session.get(User, user_id)

    def list(self, *, limit: int = 100, offset: int = 0) -> Sequence[User]:
        stmt = select(User).offset(offset).limit(limit)
        return self.session.scalars(stmt).all()

    def add(self, user: User) -> User:
        self.session.add(user)
        return user

    def attach_roles(self, user: User, roles: Iterable[Role]) -> User:
        user.roles = list(roles)
        return user


