from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://investing:investing_local@localhost:5432/investing_tool"
    redis_url: str = "redis://localhost:6379/0"
    secret_key: str = "change-me-to-a-random-string"
    schwab_client_id: str = ""
    schwab_client_secret: str = ""
    schwab_redirect_uri: str = "http://localhost:3000/api/auth/schwab/callback"
    encryption_key: str = "change-me-32-byte-key-for-tokens"
    anthropic_api_key: str = ""
    snaptrade_client_id: str = ""
    snaptrade_consumer_key: str = ""

    class Config:
        env_file = ".env"


settings = Settings()
