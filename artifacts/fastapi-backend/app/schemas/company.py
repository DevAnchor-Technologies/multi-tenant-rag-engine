from pydantic import BaseModel, Field
from datetime import datetime
from app.models.member import MemberRole


class CompanyCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    slug: str = Field(..., min_length=2, max_length=100, pattern=r"^[a-z0-9-]+$")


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
    clerk_user_id: str
    role: MemberRole
    joined_at: datetime

    model_config = {"from_attributes": True}


class AddMemberRequest(BaseModel):
    clerk_user_id: str
    role: MemberRole = MemberRole.member
