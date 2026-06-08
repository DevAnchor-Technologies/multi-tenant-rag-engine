"""
Auth endpoints — return current user identity, membership info,
email/password login, and password management.
"""
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.api.v1.deps import get_current_user, get_db
from app.middleware.tenant import get_current_tenant
from app.core.security import PasswordHasher, create_access_token, verify_access_token
from app.core.logging import logger
from app.schemas.auth import (
    AuthenticatedUser,
    LoginRequest,
    LoginResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
)
from app.models.member import CompanyMember
from app.models.join_request import JoinRequest

router = APIRouter()


@router.get("/me")
def get_me(current_user: AuthenticatedUser = Depends(get_current_user)):
    """
    Returns the authenticated user's identity.
    Does NOT require company membership.
    """
    return {
        "clerk_user_id": current_user.clerk_user_id,
        "email": current_user.email,
        "company_id": current_user.company_id,
        "role": current_user.role,
    }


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
        "email": current_user.email,
        "company_id": current_user.company_id,
        "role": current_user.role,
    }


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
):
    """
    Authenticate with email/password and return a DocuQuery JWT token.
    """
    member = db.query(CompanyMember).filter(
        CompanyMember.email == payload.email.lower()
    ).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not member.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive.",
        )
    if not member.password_hash or not PasswordHasher.verify(payload.password, member.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_access_token(data={"sub": member.email})
    return LoginResponse(
        access_token=token,
        user=AuthenticatedUser(
            email=member.email,
            company_id=member.company_id,
            role=member.role,
            must_change_password=member.must_change_password,
        ),
    )


@router.post("/password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """
    Change the current user's password.
    """
    member = db.query(CompanyMember).filter(
        CompanyMember.email == current_user.email
    ).first()
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found.")

    if not member.password_hash or not PasswordHasher.verify(payload.current_password, member.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect.",
        )

    member.password_hash = PasswordHasher.hash(payload.new_password)
    member.must_change_password = False
    db.commit()
    return {"detail": "Password updated successfully."}


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    """
    Generate a password reset token and send it to the user's email.
    For now, return the token directly (in production, send via email).
    """
    member = db.query(CompanyMember).filter(
        CompanyMember.email == payload.email.lower()
    ).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="If an account with this email exists, a reset link has been sent.",
        )

    token = str(uuid.uuid4())
    member.password_reset_token = token
    member.password_reset_expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
    db.commit()

    # In production, send an email here. For now, return the token.
    return {
        "detail": "Password reset link generated.",
        "token": token,
    }


@router.post("/reset-password")
def reset_password(
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    """
    Reset password using the token from forgot-password.
    """
    member = db.query(CompanyMember).filter(
        CompanyMember.password_reset_token == payload.token
    ).first()
    if not member:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired token.",
        )

    if member.password_reset_expires_at is None or member.password_reset_expires_at < datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired token.",
        )

    member.password_hash = PasswordHasher.hash(payload.new_password)
    member.password_reset_token = None
    member.password_reset_expires_at = None
    member.must_change_password = False
    db.commit()

    return {"detail": "Password reset successfully."}
