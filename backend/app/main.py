from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, SessionLocal, engine, ensure_schema
from .routers import admin, auth, blood, catalog, insights, inventory, messages, orders, org, reports, stockboard
from .seed import seed

app = FastAPI(title="MedSync API — Better Care, In Sync",
              description="AI-powered healthcare supply ecosystem. "
                          "AI forecasts are baseline estimates requiring human approval. "
                          "Blood is never auto-allocated.",
              version="1.0.0")

app.add_middleware(CORSMiddleware,
                   allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)
    ensure_schema()
    if settings.seed_demo:
        db = SessionLocal()
        try:
            seed(db)
        finally:
            db.close()


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "service": "medsync-api", "version": "1.0.0"}


for r in (auth.router, admin.router, catalog.router, inventory.router,
          orders.router, blood.router, insights.router, messages.router,
          org.router, reports.router, stockboard.router):
    app.include_router(r, prefix="/api/v1")

# Single-container deploys (e.g. Render): serve the built frontend from the
# same port as the API when FRONTEND_DIST points at the Vite build output.
import os

from fastapi.staticfiles import StaticFiles

_frontend_dist = os.environ.get("FRONTEND_DIST", "")
if _frontend_dist and os.path.isdir(_frontend_dist):
    app.mount("/", StaticFiles(directory=_frontend_dist, html=True), name="frontend")
