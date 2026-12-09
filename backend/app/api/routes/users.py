"""Administrator-only user-management API routes."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.dependencies.permissions import require_permissions
from app.core.permissions import Permission
from app.db.session import get_db
from app.models.user import User
from app.schemas.user import (
    UserAdminCreate,
    UserAdminUpdate,
    UserRead,
    UserRolesUpdate,
    UserStatusUpdate,
)
from app.services.audit_service import safe_client_ip
from app.services.user_service import (
    create_user,
    get_user,
    list_users,
    set_user_roles,
    set_user_status,
    update_user,
)

router = APIRouter(prefix="/users", tags=["users"])

UserReader = Annotated[User, Depends(require_permissions(Permission.USERS_READ))]
UserCreator = Annotated[User, Depends(require_permissions(Permission.USERS_CREATE))]
UserUpdater = Annotated[User, Depends(require_permissions(Permission.USERS_UPDATE))]
UserDeactivator = Annotated[
    User, Depends(require_permissions(Permission.USERS_DEACTIVATE))
]
RoleAssigner = Annotated[
    User, Depends(require_permissions(Permission.USERS_ASSIGN_ROLES))
]


@router.get(
    "",
    response_model=list[UserRead],
    summary="List users",
)
def read_users(
    _actor: UserReader,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
    db: Session = Depends(get_db),
) -> list[User]:
    return list_users(db, limit=limit, offset=offset)


@router.get(
    "/{user_id}",
    response_model=UserRead,
    summary="Get one user",
)
def read_user(
    user_id: uuid.UUID,
    _actor: UserReader,
    db: Session = Depends(get_db),
) -> User:
    return get_user(db, user_id)


@router.post(
    "",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a user",
)
def create_new_user(
    payload: UserAdminCreate,
    request: Request,
    actor: UserCreator,
    db: Session = Depends(get_db),
) -> User:
    return create_user(
        db,
        data=payload,
        actor=actor,
        ip_address=safe_client_ip(request),
    )


@router.put(
    "/{user_id}",
    response_model=UserRead,
    summary="Update a user's username or email",
)
def update_existing_user(
    user_id: uuid.UUID,
    payload: UserAdminUpdate,
    request: Request,
    actor: UserUpdater,
    db: Session = Depends(get_db),
) -> User:
    target = get_user(db, user_id)
    return update_user(
        db,
        target=target,
        data=payload,
        actor=actor,
        ip_address=safe_client_ip(request),
    )


@router.patch(
    "/{user_id}/status",
    response_model=UserRead,
    summary="Activate or deactivate a user",
)
def update_user_status(
    user_id: uuid.UUID,
    payload: UserStatusUpdate,
    request: Request,
    actor: UserDeactivator,
    db: Session = Depends(get_db),
) -> User:
    target = get_user(db, user_id)
    return set_user_status(
        db,
        target=target,
        is_active=payload.is_active,
        actor=actor,
        ip_address=safe_client_ip(request),
    )


@router.patch(
    "/{user_id}/roles",
    response_model=UserRead,
    summary="Replace a user's roles",
    description=(
        "Only administrators may assign roles. Administrators cannot change their own roles, "
        "and the last active administrator cannot lose the administrator role."
    ),
)
def update_user_roles(
    user_id: uuid.UUID,
    payload: UserRolesUpdate,
    request: Request,
    actor: RoleAssigner,
    db: Session = Depends(get_db),
) -> User:
    target = get_user(db, user_id)
    return set_user_roles(
        db,
        target=target,
        role_names=payload.role_names,
        actor=actor,
        ip_address=safe_client_ip(request),
    )
