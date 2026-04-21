from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "development"
    database_url: str = (
        "postgresql+asyncpg://socialorbit:socialorbit@localhost:5432/socialorbit"
    )
    valkey_url: str = "redis://localhost:6379/0"

    jwt_secret: str = "dev-jwt-secret-change-in-production-min-32-chars!!"
    jwt_private_key_pem: str = ""
    jwt_public_key_pem: str = ""
    jwt_issuer: str = "socialorbit"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7

    openai_api_key: str = ""
    tavily_api_key: str = ""
    telegram_bot_token: str = ""
    telegram_webhook_secret: str = ""
    langsmith_api_key: str = ""
    langsmith_project: str = "socialorbit"
    google_oauth_client_id: str = ""
    google_oauth_client_secret: str = ""
    google_oauth_redirect_uri: str = "http://localhost:8000/calendar/google/callback"
    calendar_oauth_success_redirect: str = "http://localhost:3000/commitments?calendar=connected"
    calendar_fernet_key: str = ""

    cors_origins: str = "http://localhost:3000"

    sqs_region: str = "us-east-1"
    sqs_brief_scan_url: str = ""
    sqs_nudge_scan_url: str = ""
    sqs_interaction_ingest_url: str = ""
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""

    default_model: str = "openai/gpt-4.1-mini"
    model_concierge: str = ""
    model_memory: str = ""
    model_intelligence: str = ""
    model_companion: str = ""
    model_research: str = ""
    model_nudge: str = ""
    model_quality: str = ""
    model_embedding: str = "text-embedding-3-small"

    temp_concierge: float = 0.2
    temp_companion: float = 0.7
    temp_quality: float = 0.0


def get_settings() -> Settings:
    return Settings()
