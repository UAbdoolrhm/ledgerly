# Ledgerly

**Your business. Your records. All in one place.**

Ledgerly is a mobile-first, multi-tenant digital business logbook that replaces handwritten sales and customer record books. It helps small business owners record transactions, maintain customer records, track payments and deliveries, and understand basic business performance — even when connectivity is unreliable.

## Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Recharts, IndexedDB (offline), PWA |
| Backend | Python, FastAPI, SQLAlchemy 2.0, Pydantic, Alembic |
| Database | PostgreSQL 16 |
| Infra | Docker Compose, GitHub Actions CI |

## Repository layout

```text
ledgerly/
├── frontend/    # Next.js PWA
├── backend/     # FastAPI API + migrations + tests
├── docs/        # PRD, architecture, API and database docs
├── docker-compose.yml
├── .env.example
└── README.md
```

## Quick start (Docker)

```bash
cp .env.example .env
# edit .env and set SECRET_KEY and POSTGRES_PASSWORD
docker compose up --build
```

- Frontend: http://localhost:3000
- Backend API + OpenAPI docs: http://localhost:8000/docs

## Quick start (local development, no Docker)

Prerequisites: Node 20+, Python 3.12+, PostgreSQL 16 running locally.

```bash
# 1. Environment
cp .env.example .env

# 2. Backend
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload # http://localhost:8000

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                   # http://localhost:3000
```

## Tests

```bash
# Backend
cd backend && pytest

# Frontend
cd frontend && npm test
```

## PWA installation

Once the app is running over HTTPS (or localhost), open it in Chrome/Edge on Android or desktop, then use **Install app** from the browser menu. On iOS Safari, use **Share → Add to Home Screen**. See `docs/ARCHITECTURE.md` for offline behavior.

## Deployment

See `docs/ARCHITECTURE.md` § Deployment for environment separation, HTTPS/cookie requirements, backups and health checks.

## Documentation

- [`docs/PRD.md`](docs/PRD.md) — product requirements and technical blueprint
- [`docs/MASTER_INSTRUCTIONS.md`](docs/MASTER_INSTRUCTIONS.md) — engineering rules and phases
- [`docs/API.md`](docs/API.md) — API reference
- [`docs/DATABASE.md`](docs/DATABASE.md) — schema reference
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — architecture, offline sync, deployment
- [`docs/FRONTEND.md`](docs/FRONTEND.md) — frontend structure, design system, PWA and testing
- [`docs/LOCAL_DEV_DB.md`](docs/LOCAL_DEV_DB.md) — local PostgreSQL setup used in development
