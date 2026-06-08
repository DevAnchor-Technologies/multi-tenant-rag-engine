"""
Company management endpoints.

Only company owners/admins can manage their company.
Data is strictly isolated per company — no cross-tenant access.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.api.v1.deps import get_current_user, get_db
from app.middleware.tenant import get_current_tenant
from app.core.security import PasswordHasher
from app.core.logging import logger
from app.models.company import Company
from app.models.member import CompanyMember, MemberRole
from app.models.join_request import JoinRequest, JoinRequestStatus
from app.schemas.company import (
    CompanyCreate,
    CompanyResponse,
    MemberResponse,
    AddMemberRequest,
    JoinRequestCreate,
    JoinRequestResponse,
    JoinRequestReview,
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
    Create a new company. The creating user (Clerk Owner) becomes the owner.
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
        email=payload.owner_email.lower(),
        name=payload.owner_name,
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
    Add a user to the current company.
    - Owner can add Admin (email/password) or Member (email/password).
    - Admin can add Member (email/password) only.
    """
    if current_user.role == MemberRole.admin and payload.role == MemberRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the owner can add admins.",
        )

    if current_user.role not in (MemberRole.owner, MemberRole.admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only owners and admins can add members.",
        )

    if not payload.email or not payload.name or not payload.password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="email, name, and password are required.",
        )

    existing = (
        db.query(CompanyMember)
        .filter(CompanyMember.email == payload.email.lower())
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists.",
        )

    member = CompanyMember(
        company_id=current_user.company_id,
        email=payload.email.lower(),
        name=payload.name,
        password_hash=PasswordHasher.hash(payload.password),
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

    if current_user.role == MemberRole.admin and member.role == MemberRole.owner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admins cannot remove the owner.",
        )

    if (member.email and member.email == current_user.email) or \
       (member.clerk_user_id and member.clerk_user_id == current_user.clerk_user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot remove yourself from the company.",
        )

    db.delete(member)
    db.commit()


# ── Join Request endpoints ──

@router.post("/join-requests", response_model=JoinRequestResponse, status_code=status.HTTP_201_CREATED)
def create_join_request(
    payload: JoinRequestCreate,
    db: Session = Depends(get_db),
):
    """
    Self-register: a user wants to join a company.
    Creates a pending join request that Admins must approve.
    """
    company = db.query(Company).filter(Company.slug == payload.company_slug).first()
    if not company:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Company not found.",
        )

    existing_member = (
        db.query(CompanyMember)
        .filter(CompanyMember.email == payload.email.lower())
        .first()
    )
    if existing_member:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    existing_request = (
        db.query(JoinRequest)
        .filter(
            JoinRequest.email == payload.email.lower(),
            JoinRequest.company_id == company.id,
            JoinRequest.status == JoinRequestStatus.pending,
        )
        .first()
    )
    if existing_request:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A pending join request already exists for this email.",
        )

    request = JoinRequest(
        company_id=company.id,
        name=payload.name,
        email=payload.email.lower(),
        password_hash=PasswordHasher.hash(payload.password),
    )
    db.add(request)
    db.commit()
    db.refresh(request)
    return request


@router.get("/me/join-requests", response_model=list[JoinRequestResponse])
def list_join_requests(
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """
    List all pending join requests for the current company.
    Only admins (and owners) can view.
    """
    if current_user.role not in (MemberRole.owner, MemberRole.admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can view join requests.",
        )

    requests = (
        db.query(JoinRequest)
        .filter(
            JoinRequest.company_id == current_user.company_id,
            JoinRequest.status == JoinRequestStatus.pending,
        )
        .all()
    )
    return requests


@router.post("/me/join-requests/{request_id}/review")
def review_join_request(
    request_id: str,
    payload: JoinRequestReview,
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """
    Admin or Owner approves or declines a join request.
    If approved, the user becomes a member of the company.
    """
    if current_user.role not in (MemberRole.owner, MemberRole.admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can review join requests.",
        )

    request = (
        db.query(JoinRequest)
        .filter(
            JoinRequest.id == request_id,
            JoinRequest.company_id == current_user.company_id,
        )
        .first()
    )
    if not request:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Join request not found.")

    if request.status != JoinRequestStatus.pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This request has already been reviewed.",
        )

    if payload.action == "approve":
        # Create member from join request
        member = CompanyMember(
            company_id=request.company_id,
            email=request.email,
            name=request.name,
            password_hash=request.password_hash,
            role=MemberRole.member,
        )
        db.add(member)
        request.status = JoinRequestStatus.approved
    else:
        request.status = JoinRequestStatus.declined

    from datetime import datetime, timezone
    request.reviewed_at = datetime.now(timezone.utc)
    reviewer = db.query(CompanyMember).filter(
        CompanyMember.clerk_user_id == current_user.clerk_user_id if current_user.clerk_user_id else CompanyMember.email == current_user.email
    ).first()
    if reviewer:
        request.reviewed_by_member_id = reviewer.id

    db.commit()
    return {"detail": f"Join request {payload.action}d."}
