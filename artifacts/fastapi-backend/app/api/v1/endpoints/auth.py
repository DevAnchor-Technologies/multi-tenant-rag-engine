"""
Auth endpoints — return current user identity and membership info.
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.api.v1.deps import get_current_user, get_db
from app.middleware.tenant import get_current_tenant
from app.schemas.auth import AuthenticatedUser
from app.models.member import CompanyMember

router = APIRouter()


@router.get("/me")
def get_me(current_user: AuthenticatedUser = Depends(get_current_user)):
    """
    Returns the authenticated user's Clerk ID.
    Does NOT require company membership.
    """
    return {"clerk_user_id": current_user.clerk_user_id}


@router.get("/me/company")
def get_me_company(
    current_user: AuthenticatedUser = Depends(get_current_tenant),
):
    """
    Returns the authenticated user's company membership.
    Requires the user to be a member of a company.
    """
    return {
        "clerk_user_id": current_user.clerk_user_id,
        "company_id": current_user.company_id,
        "role": current_user.role,
    }
