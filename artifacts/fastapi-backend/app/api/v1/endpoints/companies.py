"""
Company management endpoints.

Only company owners/admins can manage their company.
Data is strictly isolated per company — no cross-tenant access.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.api.v1.deps import get_current_user, get_db
from app.middleware.tenant import get_current_tenant
from app.models.company import Company
from app.models.member import CompanyMember, MemberRole
from app.schemas.company import (
    CompanyCreate,
    CompanyResponse,
    MemberResponse,
    AddMemberRequest,
)
from app.schemas.auth import AuthenticatedUser

router = APIRouter()


@router.post("", response_model=CompanyResponse, status_code=status.HTTP_201_CREATED)
def create_company(
    payload: CompanyCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Create a new company. The creating user becomes the owner.
    A user can only belong to one company (enforced at membership level).
    """
    existing_membership = (
        db.query(CompanyMember)
        .filter(CompanyMember.clerk_user_id == current_user.clerk_user_id)
        .first()
    )
    if existing_membership:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You are already a member of a company.",
        )

    slug_conflict = db.query(Company).filter(Company.slug == payload.slug).first()
    if slug_conflict:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A company with this slug already exists.",
        )

    company = Company(name=payload.name, slug=payload.slug)
    db.add(company)
    db.flush()

    member = CompanyMember(
        company_id=company.id,
        clerk_user_id=current_user.clerk_user_id,
        role=MemberRole.owner,
    )
    db.add(member)
    db.commit()
    db.refresh(company)
    return company


@router.get("/me", response_model=CompanyResponse)
def get_my_company(
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """Return the company the current user belongs to."""
    company = db.query(Company).filter(Company.id == current_user.company_id).first()
    if not company:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found.")
    return company


@router.get("/me/members", response_model=list[MemberResponse])
def list_company_members(
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """List all members of the current user's company."""
    members = (
        db.query(CompanyMember)
        .filter(CompanyMember.company_id == current_user.company_id)
        .all()
    )
    return members


@router.post("/me/members", response_model=MemberResponse, status_code=status.HTTP_201_CREATED)
def add_member(
    payload: AddMemberRequest,
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """
    Add a user to the current company. Requires owner or admin role.
    The target user must not already belong to another company.
    """
    if current_user.role not in (MemberRole.owner, MemberRole.admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only owners and admins can add members.",
        )

    existing = (
        db.query(CompanyMember)
        .filter(CompanyMember.clerk_user_id == payload.clerk_user_id)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This user is already a member of a company.",
        )

    member = CompanyMember(
        company_id=current_user.company_id,
        clerk_user_id=payload.clerk_user_id,
        role=payload.role,
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    return member


@router.delete("/me/members/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    member_id: str,
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """Remove a member from the company. Owners and admins only. Cannot remove yourself."""
    if current_user.role not in (MemberRole.owner, MemberRole.admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only owners and admins can remove members.",
        )

    member = (
        db.query(CompanyMember)
        .filter(
            CompanyMember.id == member_id,
            CompanyMember.company_id == current_user.company_id,
        )
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found.")

    if member.clerk_user_id == current_user.clerk_user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot remove yourself from the company.",
        )

    db.delete(member)
    db.commit()
