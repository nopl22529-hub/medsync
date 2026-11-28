# MedSync — Better Care, In Sync

AI-powered healthcare supply ecosystem MVP connecting **hospitals, pharmacies,
pharmaceutical companies, medical suppliers, and blood banks**: inventory
monitoring, shortage prediction (baseline), supplier marketplace & matching,
purchase orders, blood requests (manual review only), smart redistribution
suggestions, notifications, and role-based analytics.

> **Demo data only.** Every seeded record is simulated (`is_demo=true`). No real
> patient data. Forecasts are baseline moving-average estimates, **not clinically
> validated**, and every AI/blood action requires human approval.

## Stack

- **Frontend:** React + TypeScript + Vite, Tailwind CSS, Lucide icons, Recharts, i18next (Arabic RTL / English LTR)
- **Backend:** Python + FastAPI, REST + Swagger (`/docs`), JWT auth + RBAC
- **Database:** PostgreSQL (Docker) via SQLAlchemy; SQLite fallback for local dev
- **AI:** baseline forecasting + transparent supplier matching + redistribution rules (Pandas/NumPy/scikit-learn in requirements for extension)

## Run on GitHub Codespaces (no local install)

GitHub Pages cannot run this app (static hosting only — no backend/database),
and GitHub Actions only builds/tests. To run the full stack on GitHub's
servers for a demo, use **Codespaces**:

1. Open the repo → green **Code** button → **Codespaces** tab → **Create codespace on main**.
2. In the Codespace terminal run: `docker compose up --build`
3. Open the forwarded **port 5173** (Ports tab) — that's the app. Port 8000 is the API (`/docs` for Swagger).

The Codespace is a temporary dev environment (it stops when idle), not
production hosting. For always-on hosting use a PaaS (Render/Railway/Fly.io)
with the same `docker-compose.yml` services.

## Quick start (Docker — recommended)

```bash
cp .env.example .env   # set a real SECRET_KEY
docker compose up --build
```

- Frontend: http://localhost:5173
- API + Swagger: http://localhost:8000/docs
- Health: http://localhost:8000/health

## Quick start (local, no Docker)

Backend (SQLite):

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env   # set DATABASE_URL=sqlite:///./medsync.db for local dev
uvicorn app.main:app --reload --port 8000
```

Frontend:

```bash
cd frontend
npm install
npm run dev   # http://localhost:5173 (proxies /api to :8000)
```

## Demo accounts (simulated)

Password for all: `Demo1234!`

| Role | Email |
|---|---|
| Super Admin | `admin@medsync.demo` |
| Hospital Admin | `hospital1@medsync.demo` … `hospital3@` |
| Pharmacy Manager | `pharmacy1@medsync.demo` … `pharmacy5@` |
| Pharma Manager | `pharma1@medsync.demo` … `pharma3@` |
| Supplier Manager | `supplier1@medsync.demo` … `supplier5@` |
| Blood Bank Admin | `bloodbank1@medsync.demo`, `bloodbank2@` |

Seeded demo data: 3 hospitals, 5 pharmacies, 3 pharma companies, 5 suppliers,
2 blood banks, 22 products, inventory + 28-day consumption, supplier offers,
sample orders/ratings, blood units/requests — all flagged simulated.

## Tests

```bash
cd backend && python -m pytest tests/ -q
cd frontend && npm run build
```

## Docs

- [Architecture, folder structure & DB schema](docs/ARCHITECTURE.md)
- [API reference](docs/API.md) (live Swagger at `/docs` is authoritative)

## Security notes

JWT access/refresh tokens, salted password hashing, RBAC on every endpoint,
organization-level data isolation (cross-org access only where designed:
marketplace search, blood availability), audit logging, input validation via
Pydantic, secrets via environment variables. Blood is **never** auto-allocated.
