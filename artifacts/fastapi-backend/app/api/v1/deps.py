"""
Shared FastAPI dependencies for v1 endpoints.
"""
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.middleware.auth import extract_token, verify_clerk_token
from app.schemas.auth import AuthenticatedUser


def get_current_user(request: Request) -> AuthenticatedUser:
    """
    Extracts and verifies the Clerk JWT from the Authorization header.
    Returns an AuthenticatedUser with the clerk_user_id.
    """
    token = extract_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated. Provide a Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    claims = verify_clerk_token(token)
    clerk_user_id = claims.get("sub")
    if not clerk_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token: missing subject claim.",
        )

    return AuthenticatedUser(clerk_user_id=clerk_user_id)


# Re-export get_db for convenience
__all__ = ["get_current_user", "get_db"]
