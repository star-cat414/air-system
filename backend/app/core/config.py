"""Application configuration loaded from environment variables and ``.env``."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the AIR-System backend.

    Secrets use ``SecretStr`` so accidental log statements cannot reveal them.
    The checked-in ``.env.example`` documents every supported value.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Automated Incident Response System"
    app_version: str = "0.1.0"
    environment: Literal["development", "testing", "production"] = "development"
    debug: bool = False
    api_prefix: str = "/api"
    host: str = "127.0.0.1"
    port: int = Field(default=8000, ge=1, le=65535)

    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
    )
    log_level: str = "INFO"

    # PostgreSQL (SQLAlchemy 2.x + psycopg 3).
    database_url: SecretStr = SecretStr(
        "postgresql+psycopg://air_user:CHANGE_ME@localhost:5432/air_system"
    )
    database_pool_size: int = Field(default=5, ge=1, le=50)
    database_max_overflow: int = Field(default=10, ge=0, le=50)
    database_pool_recycle_seconds: int = Field(default=1800, ge=60)
    database_connect_timeout_seconds: int = Field(default=3, ge=1, le=30)
    database_echo: bool = False

    @field_validator("api_prefix")
    @classmethod
    def normalize_api_prefix(cls, value: str) -> str:
        value = value.strip()
        if not value.startswith("/"):
            value = f"/{value}"
        return value.rstrip("/") or "/"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: object) -> object:
        """Accept a JSON array or a comma-separated list from the environment."""

        if isinstance(value, str) and not value.lstrip().startswith("["):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @field_validator("cors_origins")
    @classmethod
    def validate_cors_origins(cls, value: list[str]) -> list[str]:
        origins = [origin.rstrip("/") for origin in value if origin.strip()]
        if not origins:
            raise ValueError("At least one CORS origin must be configured.")
        return origins

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: SecretStr) -> SecretStr:
        url = value.get_secret_value()
        if not url.startswith("postgresql+psycopg://"):
            raise ValueError(
                "DATABASE_URL must use postgresql+psycopg:// (SQLAlchemy + psycopg 3)."
            )
        return value

    @model_validator(mode="after")
    def validate_production_safety(self) -> "Settings":
        if self.environment != "production":
            return self
        if self.debug:
            raise ValueError("DEBUG must be disabled in production.")
        if "*" in self.cors_origins:
            raise ValueError("Wildcard CORS origins are not allowed in production.")
        if "CHANGE_ME" in self.database_url.get_secret_value():
            raise ValueError("The example database password cannot be used in production.")
        return self


@lru_cache
def get_settings() -> Settings:
    """Return a cached settings object for the lifetime of the process."""

    return Settings()
