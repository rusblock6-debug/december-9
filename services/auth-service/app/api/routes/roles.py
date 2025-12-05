"""Role and permission management endpoints."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_admin_user, get_db
from app.models.enums import PermissionCode
from app.models.user import User
from app.repositories.role_repository import RoleRepository
from app.schemas.role import PermissionRead, RoleCreate, RoleRead

router = APIRouter()


@router.get("/roles", response_model=list[RoleRead])
def list_roles(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_admin_user),
) -> list[RoleRead]:
    """
    List all roles with their permissions. Admin only.
    """
    repo = RoleRepository(db)
    roles = repo.list_all()
    
    return [
        RoleRead(
            id=role.id,
            name=role.name,
            label=role.label,
            description=role.description,
            system_default=role.system_default,
            permissions=[
                PermissionRead(
                    code=perm.code,
                    description=perm.description,
                )
                for perm in role.permissions
            ],
        )
        for role in roles
    ]


@router.get("/roles/{role_id}", response_model=RoleRead)
def get_role(
    role_id: uuid.UUID,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_admin_user),
) -> RoleRead:
    """
    Get a specific role by ID. Admin only.
    """
    repo = RoleRepository(db)
    role = repo.get_by_id(role_id)
    
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Role not found",
        )
    
    return RoleRead(
        id=role.id,
        name=role.name,
        label=role.label,
        description=role.description,
        system_default=role.system_default,
        permissions=[
            PermissionRead(
                code=perm.code,
                description=perm.description,
                
            )
            for perm in role.permissions
        ],
    )


@router.get("/roles/permissions/all", response_model=list[PermissionRead])
def list_permissions(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_admin_user),
) -> list[PermissionRead]:
    """
    List all available permissions. Admin only.
    """
    repo = RoleRepository(db)
    permissions = repo.list_all_permissions()
    
    return [
        PermissionRead(
            code=perm.code,
            description=perm.description,
            
        )
        for perm in permissions
    ]


@router.post("/roles", response_model=RoleRead, status_code=status.HTTP_201_CREATED)
def create_role(
    role_data: RoleCreate,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_admin_user),
) -> RoleRead:
    """
    Create a new role. Admin only.
    """
    repo = RoleRepository(db)

    # Check if role name already exists
    existing = repo.get_by_name(role_data.name)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role with this name already exists",
        )

    # Create role
    role = repo.create_with_permissions(
        name=role_data.name,
        label=role_data.label,
        description=role_data.description,
        permission_codes=role_data.permission_codes,
    )

    db.commit()
    db.refresh(role)

    return RoleRead(
        id=role.id,
        name=role.name,
        label=role.label,
        description=role.description,
        system_default=role.system_default,
        permissions=[
            PermissionRead(
                code=perm.code,
                description=perm.description,
                
            )
            for perm in role.permissions
        ],
    )


@router.delete("/roles/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_role(
    role_id: uuid.UUID,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_admin_user),
) -> None:
    """
    Delete a role. Admin only. Cannot delete system roles.
    """
    repo = RoleRepository(db)
    role = repo.get_by_id(role_id)
    
    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Role not found",
        )
    
    if role.system_default:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete system role",
        )
    
    repo.delete(role)
    db.commit()

