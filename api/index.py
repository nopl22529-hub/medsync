"""Vercel serverless entrypoint: exposes the MedSync FastAPI app.

Vercel's filesystem is read-only except /tmp, so the demo SQLite DB lives
there and is re-seeded on cold start (demo data only, by design).
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
os.environ.setdefault("DATABASE_URL", "sqlite:////tmp/medsync.db")
os.environ.setdefault("SECRET_KEY", "medsync-demo-secret")
os.environ.setdefault("CORS_ORIGINS", "*")

from app.main import app  # noqa: E402,F401
