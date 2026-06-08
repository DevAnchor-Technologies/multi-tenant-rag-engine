from pydantic import BaseModel, Field
from datetime import datetime
from app.models.member import MemberRole


class CompanyCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    slug: str = Field(..., min_length=2, max_length=100, pattern=r"^[a-z0-9-]+$")
    owner_email: str = Field(..., pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    owner_name: str = Field(..., min_length=1, max_length=255)


class CompanyResponse(BaseModel):
    id: str
    name: str
    slug: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class MemberResponse(BaseModel):
    id: str
    company_id: str
    clerk_user_id: str | None
    email: str
    name: str
    role: MemberRole
    is_active: bool
    joined_at: datetime

    model_config = {"from_attributes": True}


class AddMemberRequest(BaseModel):
    clerk_user_id: str | None = None
    email: str | None = None
    name: str | None = None
    password: str | None = None
    role: MemberRole = MemberRole.member


class JoinRequestCreate(BaseModel):
    company_slug: str
    name: str = Field(..., min_length=1, max_length=255)
    email: str = Field(..., pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: str = Field(..., min_length=8, max_length=128)


class JoinRequestResponse(BaseModel):
    id: str
    company_id: str
    name: str
    email: str
    status: str
    requested_at: datetime
    reviewed_at: datetime | None

    model_config = {"from_attributes": True}


class JoinRequestReview(BaseModel):
    action: str = Field(..., pattern=r"^(approve|decline)$")
