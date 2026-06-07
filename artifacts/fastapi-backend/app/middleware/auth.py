"""
Clerk JWT authentication middleware for FastAPI.

Verifies the Bearer token from the Authorization header using Clerk's
JWKS endpoint and injects the authenticated user into the request state.
"""
import httpx
import jwt
from jwt import PyJWKClient
from fastapi import Request, HTTPException, status
from functools import lru_cache
from app.core.config import get_settings
from app.core.logging import logger

_jwks_client: PyJWKClient | None = None


@lru_cache(maxsize=1)
def _get_jwks_client() -> PyJWKClient:
    settings = get_settings()
    # Extract the Clerk instance ID from the publishable key
    # pk_test_xxx or pk_live_xxx  ->  decode base64 payload = clerk.<instance>.accounts.dev
    pub_key = settings.clerk_publishable_key
    if pub_key:
        try:
            import base64
            # The publishable key is: pk_<env>_<base64>
            b64 = pub_key.split("_", 2)[-1]
            # Pad if needed
            b64 += "=" * (-len(b64) % 4)
            decoded = base64.b64decode(b64).decode("utf-8").rstrip("$")
            jwks_url = f"https://{decoded}/.well-known/jwks.json"
        except Exception:
            jwks_url = "https://api.clerk.com/v1/jwks"
    else:
        jwks_url = "https://api.clerk.com/v1/jwks"

    logger.info(f"JWKS URL: {jwks_url}")
    return PyJWKClient(jwks_url, cache_keys=True)


def verify_clerk_token(token: str) -> dict:
    """
    Verify a Clerk session JWT and return the decoded claims.
    Raises HTTPException 401 on failure.
    """
    try:
        jwks = _get_jwks_client()
        signing_key = jwks.get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            options={"verify_aud": False},
        )
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidTokenError as exc:
        logger.warning(f"Invalid token: {exc}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except Exception as exc:
        logger.error(f"Token verification error: {exc}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


def extract_token(request: Request) -> str | None:
    """Extract Bearer token from Authorization header."""
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[len("Bearer "):]
    return None
