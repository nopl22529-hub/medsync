#!/usr/bin/env bash
# MedSync on Replit: backend (FastAPI :8000, SQLite demo DB) + frontend (Vite :5000, proxies /api)
set -e
cd "$(dirname "$0")"

cd backend
if [ ! -d .venv ]; then python -m venv .venv; fi
.venv/bin/pip install -q fastapi "uvicorn[standard]" SQLAlchemy pydantic pydantic-settings "python-jose[cryptography]" passlib python-multipart email-validator python-dotenv
DATABASE_URL=sqlite:///./medsync.db SECRET_KEY=dev CORS_ORIGINS='*' .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 &
cd ..

cd frontend
npm install --no-audit --no-fund
npm run dev -- --host 0.0.0.0 --port 5000
