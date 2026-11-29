import os

from pydantic_settings import BaseSettings

# On Vercel the filesystem is read-only except /tmp; use a throwaway demo DB there.
_ON_VERCEL = bool(os.environ.get("VERCEL"))


class Settings(BaseSettings):
    database_url: str = "sqlite:////tmp/medsync.db" if _ON_VERCEL else "sqlite:///./medsync.db"
    secret_key: str = "dev-only-change-me"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 7
    cors_origins: str = "*" if _ON_VERCEL else "http://localhost:5173"
    seed_demo: bool = False
    google_client_id: str = "719808289976-tik2rg1pbgv22u2l6v9h9a7ovm0i5oaj.apps.googleusercontent.com"

    class Config:
        env_file = ".env"


settings = Settings()
