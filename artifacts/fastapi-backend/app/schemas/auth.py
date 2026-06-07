from pydantic import BaseModel
from app.models.member import MemberRole


class AuthenticatedUser(BaseModel):
    clerk_user_id: str
    company_id: str | None = None
    role: MemberRole | None = None
