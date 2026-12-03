"""Application configuration (env-driven, no secrets in code)."""

from __future__ import annotations

from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All backend settings come from the environment (or a local .env)."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Ledgerly API"
    environment: str = Field(default="development")
    debug: bool = False

    # --- Secrets ---
    secret_key: str = Field(default="dev_only_secret_key_replace_in_production")

    # --- Database ---
    database_url: str = Field(
        default="postgresql+psycopg://ledgerly:change_me_in_dev@localhost:5432/ledgerly"
    )
    # Fallback values used when DATABASE_URL is not provided explicitly.
    postgres_user: str = "ledgerly"
    postgres_password: str = "change_me_in_dev"
    postgres_db: str = "ledgerly"
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    database_url_override: str = ""  # alias support

    # --- CORS / cookies ---
    cors_origins: str = Field(default="http://localhost:3000")
    cookie_secure: bool = False
    cookie_samesite: str = "lax"
    access_token_expire_minutes: int = 60
    refresh_token_expire_minutes: int = 60 * 24 * 14

    # --- Session cookies ---
    session_cookie_name: str = "ledgerly_session"
    csrf_cookie_name: str = "ledgerly_csrf"
    active_business_cookie_name: str = "ledgerly_business"

    # --- Security ---
    auth_rate_limit: int = 20  # requests per window
    auth_rate_window_seconds: int = 60
    reset_token_expire_minutes: int = 30

    @field_validator("cookie_samesite")
    @classmethod
    def _validate_samesite(cls, v: str) -> str:
        v = v.lower()
        if v not in {"lax", "strict", "none"}:
            raise ValueError("COOKIE_SAMESITE must be lax, strict or none")
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_database_url(self) -> str:
        """Explicit DATABASE_URL wins; otherwise compose from POSTGRES_* vars."""
        return self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
