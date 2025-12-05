"""Configuration utilities for the object service."""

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

    app_name: str = Field(default="object-service", alias="APP_NAME")
    debug: bool = Field(default=False, alias="DEBUG")

    database_url: str = Field(
        default="postgresql+psycopg://postgres:postgres@object-db:5432/object_db",
        alias="DATABASE_URL",
    )

    redis_url: str = Field(default="redis://redis:6379/1", alias="REDIS_URL")
    redis_channel_prefix: str = Field(default="dashboard", alias="REDIS_CHANNEL_PREFIX")
    object_event_channel: str = Field(
        default="objects.events", alias="OBJECT_EVENT_CHANNEL"
    )

    map_upload_dir: str = Field(default="/app/uploads/maps", alias="MAP_UPLOAD_DIR")

    api_prefix: str = Field(default="/api", alias="API_PREFIX")
    cors_origins: List[str] = Field(default_factory=lambda: ["*"], alias="CORS_ORIGINS")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached service settings."""

    return Settings()

