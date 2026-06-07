"""
Document management endpoints.

RBAC:
  - owner / admin : upload, delete, read
  - member        : read only
"""
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.api.v1.deps import get_db
from app.middleware.tenant import get_current_tenant
from app.models.member import MemberRole
from app.schemas.auth import AuthenticatedUser

router = APIRouter()

# ---------------------------------------------------------------------------
# In-memory store for Milestone 2 (replaced by DB in Milestone 3)
# ---------------------------------------------------------------------------
_DOCUMENTS: dict[str, list[dict]] = {}


def _company_docs(company_id: str) -> list[dict]:
    return _DOCUMENTS.setdefault(company_id, [])


@router.get("", response_model=list[dict])
def list_documents(
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """All members can list company documents."""
    return _company_docs(current_user.company_id)


@router.post("", status_code=status.HTTP_201_CREATED)
def upload_document(
    payload: dict,
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """Upload a document — owner and admin only."""
    if current_user.role not in (MemberRole.owner, MemberRole.admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only owners and admins can upload documents.",
        )
    doc = {
        "id": str(uuid.uuid4()),
        "name": payload.get("name", "Untitled"),
        "file_type": payload.get("file_type", "pdf"),
        "size_bytes": payload.get("size_bytes", 0),
        "uploaded_by": current_user.clerk_user_id,
        "download_url": payload.get("download_url"),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _company_docs(current_user.company_id).append(doc)
    return doc


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: str,
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """Delete a document — owner and admin only."""
    if current_user.role not in (MemberRole.owner, MemberRole.admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only owners and admins can delete documents.",
        )
    docs = _company_docs(current_user.company_id)
    for i, doc in enumerate(docs):
        if doc["id"] == document_id:
            docs.pop(i)
            return
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
