"""
Tenant isolation dependency.

Resolves which company the authenticated user belongs to and enforces
that all data access is scoped to that company.
"""
from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.member import CompanyMember
from app.schemas.auth import AuthenticatedUser
from app.api.v1.deps import get_current_user


def get_current_tenant(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    """
    Resolves the company membership for the current user.
    Raises 403 if the user is not a member of any company.
    """
    query = db.query(CompanyMember)
    if current_user.clerk_user_id:
        query = query.filter(CompanyMember.clerk_user_id == current_user.clerk_user_id)
    elif current_user.email:
        query = query.filter(CompanyMember.email == current_user.email)
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a member of any company. Contact your administrator.",
        )

    membership = query.first()

    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a member of any company. Contact your administrator.",
        )

    return AuthenticatedUser(
        clerk_user_id=current_user.clerk_user_id,
        email=current_user.email,
        company_id=membership.company_id,
        role=membership.role,
        must_change_password=membership.must_change_password,
    )
