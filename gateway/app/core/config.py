"""Configuration utilities for the API gateway."""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", ".env.local"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = Field(default="dashboard-gateway", alias="APP_NAME")
    debug: bool = Field(default=False, alias="DEBUG")

    auth_service_url: str = Field(default="http://auth-service:8000/api", alias="AUTH_SERVICE_URL")
    object_service_url: str = Field(default="http://object-service:8001/api", alias="OBJECT_SERVICE_URL")

    redis_url: str = Field(default="redis://redis:6379/2", alias="REDIS_URL")
    redis_channel_prefix: str = Field(default="dashboard", alias="REDIS_CHANNEL_PREFIX")
    objects_channel: str = Field(default="objects.events", alias="OBJECTS_CHANNEL")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()

