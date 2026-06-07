"""
Document query endpoints — stub with dummy data for Milestone 2.

All members can query. Actual RAG pipeline replaced dummy responses in Milestone 3+.
"""
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from app.api.v1.deps import get_db
from app.middleware.tenant import get_current_tenant
from app.schemas.auth import AuthenticatedUser

router = APIRouter()

# ---------------------------------------------------------------------------
# In-memory session store (replaced by DB in Milestone 3)
# ---------------------------------------------------------------------------
_SESSIONS: dict[str, list[dict]] = {}  # company_id -> list of sessions
_MESSAGES: dict[str, list[dict]] = {}  # session_id -> list of messages


class QueryPayload(BaseModel):
    query: str
    session_id: Optional[str] = None


DUMMY_SOURCES = [
    {
        "document_id": "doc-001",
        "document_name": "Employee Handbook 2024.pdf",
        "excerpt": "All employees are entitled to 20 days of paid leave per year, accrued monthly at a rate of 1.67 days.",
        "download_url": None,
    },
    {
        "document_id": "doc-002",
        "document_name": "HR Policy Manual.pdf",
        "excerpt": "Remote work requests must be submitted at least 48 hours in advance and approved by the direct manager.",
        "download_url": None,
    },
]

DUMMY_ANSWERS = [
    "Based on the company documents, employees are entitled to **20 days** of paid annual leave, accrued monthly. Remote work requests require **48 hours' notice** and manager approval.",
    "According to the HR Policy Manual, performance reviews are conducted **bi-annually** — in June and December. Employees are evaluated on five core competencies including collaboration, communication, and delivery.",
    "The company's data security policy requires all confidential documents to be stored in approved cloud storage only. Personal devices must have full-disk encryption enabled before accessing company data.",
    "Based on the onboarding documentation, new employees should complete their IT setup within the first two days, including VPN access, email configuration, and security training.",
]


def _get_dummy_answer(query: str) -> str:
    idx = len(query) % len(DUMMY_ANSWERS)
    return DUMMY_ANSWERS[idx]


def _company_sessions(company_id: str, user_id: str) -> list[dict]:
    key = f"{company_id}:{user_id}"
    return _SESSIONS.setdefault(key, [])


@router.post("")
def query_documents(
    payload: QueryPayload,
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """Query documents. Creates a new session or continues existing one."""
    now = datetime.now(timezone.utc).isoformat()

    # Resolve or create session
    session_id = payload.session_id
    sessions = _company_sessions(current_user.company_id, current_user.clerk_user_id)

    if session_id:
        existing = next((s for s in sessions if s["id"] == session_id), None)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
        existing["message_count"] = existing.get("message_count", 0) + 2
    else:
        session_id = str(uuid.uuid4())
        new_session = {
            "id": session_id,
            "title": payload.query[:60] + ("..." if len(payload.query) > 60 else ""),
            "created_at": now,
            "message_count": 2,
        }
        sessions.insert(0, new_session)

    # Store user message
    user_msg = {
        "id": str(uuid.uuid4()),
        "role": "user",
        "content": payload.query,
        "sources": [],
        "created_at": now,
    }
    answer = _get_dummy_answer(payload.query)
    assistant_msg = {
        "id": str(uuid.uuid4()),
        "role": "assistant",
        "content": answer,
        "sources": DUMMY_SOURCES,
        "created_at": now,
    }
    msgs = _MESSAGES.setdefault(session_id, [])
    msgs.append(user_msg)
    msgs.append(assistant_msg)

    return {
        "session_id": session_id,
        "answer": answer,
        "sources": DUMMY_SOURCES,
    }


@router.get("/history")
def get_query_history(
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """Return the current user's chat sessions."""
    return _company_sessions(current_user.company_id, current_user.clerk_user_id)


@router.get("/history/{session_id}")
def get_chat_session(
    session_id: str,
    current_user: AuthenticatedUser = Depends(get_current_tenant),
    db: Session = Depends(get_db),
):
    """Return all messages in a specific chat session."""
    sessions = _company_sessions(current_user.company_id, current_user.clerk_user_id)
    session = next((s for s in sessions if s["id"] == session_id), None)
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    return {
        "id": session["id"],
        "title": session["title"],
        "created_at": session["created_at"],
        "messages": _MESSAGES.get(session_id, []),
    }
