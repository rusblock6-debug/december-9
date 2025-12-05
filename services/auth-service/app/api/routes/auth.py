"""Authentication and profile endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_current_user
from app.core.config import get_settings
from app.core.security import create_access_token, verify_password
from app.db import get_db
from app.models import User
from app.repositories import UserRepository
from app.schemas import AuthResponse, LoginRequest, UserProfile

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db=Depends(get_db)) -> AuthResponse:
    user_repo = UserRepository(db)
    user = user_repo.get_by_email(payload.email)
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )

    roles = [role.name for role in user.roles]
    token = create_access_token({"sub": str(user.id), "roles": roles})
    settings = get_settings()
    profile = UserProfile(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        roles=roles,
    )
    return AuthResponse(
        access_token=token,
        token_type="bearer",
        expires_in=settings.access_token_ttl_minutes * 60,
        user=profile,
    )


@router.get("/me", response_model=UserProfile)
def read_profile(current_user: User = Depends(get_current_user)) -> UserProfile:
    roles = [role.name for role in current_user.roles]
    return UserProfile(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        roles=roles,
    )

