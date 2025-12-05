"""User management endpoints."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_admin_user, get_db
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.user import UserCreate, UserUpdate, UserWithRoles

router = APIRouter()


@router.get("/users", response_model=list[UserWithRoles])
def list_users(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_admin_user),
) -> list[UserWithRoles]:
    """
    List all users. Admin only.
    """
    repo = UserRepository(db)
    users = repo.list_all()
    
    # Convert to response format
    result = []
    for user in users:
        user_dict = {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "is_active": user.is_active,
            "created_at": user.created_at,
            "updated_at": user.updated_at,
            "roles": [role.name for role in user.roles],
        }
        result.append(UserWithRoles(**user_dict))
    
    return result


@router.get("/users/{user_id}", response_model=UserWithRoles)
def get_user(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_admin_user),
) -> UserWithRoles:
    """
    Get a specific user by ID. Admin only.
    """
    repo = UserRepository(db)
    user = repo.get_by_id(user_id)
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    
    return UserWithRoles(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        is_active=user.is_active,
        created_at=user.created_at,
        updated_at=user.updated_at,
        roles=[role.name for role in user.roles],
    )


@router.post("/users", response_model=UserWithRoles, status_code=status.HTTP_201_CREATED)
def create_user(
    user_data: UserCreate,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_admin_user),
) -> UserWithRoles:
    """
    Create a new user. Admin only.
    """
    repo = UserRepository(db)
    
    # Check if user already exists
    existing_user = repo.get_by_email(user_data.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User with this email already exists",
        )
    
    # Create user with roles
    user = repo.create_with_roles(
        email=user_data.email,
        password=user_data.password,
        full_name=user_data.full_name,
        is_active=user_data.is_active,
        role_names=user_data.role_names,
    )
    
    db.commit()
    db.refresh(user)
    
    return UserWithRoles(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        is_active=user.is_active,
        created_at=user.created_at,
        updated_at=user.updated_at,
        roles=[role.name for role in user.roles],
    )


@router.patch("/users/{user_id}", response_model=UserWithRoles)
def update_user(
    user_id: uuid.UUID,
    user_data: UserUpdate,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_admin_user),
) -> UserWithRoles:
    """
    Update a user. Admin only.
    """
    repo = UserRepository(db)
    user = repo.get_by_id(user_id)
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    
    # Update user fields
    update_data = user_data.model_dump(exclude_unset=True)
    
    if "email" in update_data:
        # Check if new email is already taken
        existing = repo.get_by_email(update_data["email"])
        if existing and existing.id != user_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already taken",
            )
        user.email = update_data["email"]
    
    if "full_name" in update_data:
        user.full_name = update_data["full_name"]
    
    if "is_active" in update_data:
        user.is_active = update_data["is_active"]
    
    if "password" in update_data and update_data["password"]:
        from app.core.security import get_password_hash
        user.hashed_password = get_password_hash(update_data["password"])
    
    # Update roles if provided
    if user_data.role_names is not None:
        repo.update_user_roles(user, user_data.role_names)

    db.commit()
    db.refresh(user)
    
    return UserWithRoles(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        is_active=user.is_active,
        created_at=user.created_at,
        updated_at=user.updated_at,
        roles=[role.name for role in user.roles],
    )


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> None:
    """
    Delete a user. Admin only. Cannot delete yourself.
    """
    if current_user.id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete yourself",
        )
    
    repo = UserRepository(db)
    user = repo.get_by_id(user_id)
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    
    repo.delete(user)
    db.commit()

