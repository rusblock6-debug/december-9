"""Configuration utilities for the auth service."""

from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Base configuration loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", ".env.local"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = Field(default="auth-service", alias="APP_NAME")
    debug: bool = Field(default=False, alias="DEBUG")

    database_url: str = Field(
        default="postgresql+psycopg://postgres:postgres@auth-db:5432/auth_db",
        alias="DATABASE_URL",
    )

    redis_url: str = Field(default="redis://redis:6379/0", alias="REDIS_URL")
    redis_channel_prefix: str = Field(default="dashboard", alias="REDIS_CHANNEL_PREFIX")
    object_event_channel: str = Field(
        default="objects.events", alias="OBJECT_EVENT_CHANNEL"
    )

    access_token_secret: str = Field(
        default="change-me", alias="ACCESS_TOKEN_SECRET"
    )
    refresh_token_secret: str = Field(
        default="change-me-too", alias="REFRESH_TOKEN_SECRET"
    )
    token_algorithm: str = Field(default="HS256", alias="TOKEN_ALGORITHM")
    access_token_ttl_minutes: int = Field(default=30, alias="ACCESS_TOKEN_TTL")
    refresh_token_ttl_minutes: int = Field(default=60 * 24 * 7, alias="REFRESH_TOKEN_TTL")

    api_prefix: str = Field(default="/api", alias="API_PREFIX")
    cors_origins: List[str] = Field(default_factory=lambda: ["*"], alias="CORS_ORIGINS")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached service settings."""

    return Settings()

