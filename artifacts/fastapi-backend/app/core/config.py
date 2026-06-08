from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    app_name: str = "DocuQuery API"
    app_version: str = "0.1.0"
    debug: bool = False

    database_url: str
    clerk_secret_key: str
    clerk_publishable_key: str = ""
    session_secret: str = ""

    allowed_origins: list[str] = ["*"]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    return Settings()
