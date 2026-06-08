"""
Shared FastAPI dependencies for v1 endpoints.
"""
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.middleware.auth import extract_token, verify_clerk_token
from app.core.security import verify_access_token
from app.models.member import CompanyMember
from app.schemas.auth import AuthenticatedUser


def get_current_user(request: Request, db: Session = Depends(get_db)) -> AuthenticatedUser:
    """
    Extracts and verifies the auth token from the Authorization header.
    Supports both Clerk JWT and DocuQuery internal JWT.
    """
    token = extract_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated. Provide a Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Try Clerk JWT first
    try:
        claims = verify_clerk_token(token)
        clerk_user_id = claims.get("sub")
        if clerk_user_id:
            # Find the member record for this Clerk user
            member = db.query(CompanyMember).filter(
                CompanyMember.clerk_user_id == clerk_user_id
            ).first()
            if member:
                return AuthenticatedUser(
                    clerk_user_id=clerk_user_id,
                    email=member.email,
                    company_id=member.company_id,
                    role=member.role,
                    must_change_password=member.must_change_password,
                )
            return AuthenticatedUser(clerk_user_id=clerk_user_id)
    except Exception:
        pass

    # Fall back to DocuQuery internal JWT
    try:
        claims = verify_access_token(token)
        email = claims.get("sub")
        if email:
            member = db.query(CompanyMember).filter(
                CompanyMember.email == email
            ).first()
            if member:
                return AuthenticatedUser(
                    email=email,
                    company_id=member.company_id,
                    role=member.role,
                    must_change_password=member.must_change_password,
                )
    except Exception:
        pass

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid token.",
        headers={"WWW-Authenticate": "Bearer"},
    )


# Re-export get_db for convenience
__all__ = ["get_current_user", "get_db"]
