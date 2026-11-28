from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "sqlite:///./medsync.db"
    secret_key: str = "dev-only-change-me"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 7
    cors_origins: str = "http://localhost:5173"
    seed_demo: bool = True

    class Config:
        env_file = ".env"


settings = Settings()
