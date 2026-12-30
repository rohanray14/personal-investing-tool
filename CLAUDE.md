# Personal Investing Tool

Broker-agnostic portfolio management, tax strategy, and investment analysis platform.

## Tech Stack

- **Frontend:** Next.js 14 + TypeScript + Tailwind CSS (requires Node 18+)
- **Backend:** FastAPI + Python 3.13 + async SQLAlchemy
- **Database:** PostgreSQL 16 (Homebrew)
- **Cache/Queue:** Redis 7 (Homebrew) + Celery
- **Charts:** Recharts
- **Auth:** JWT (PyJWT) + bcrypt (direct, not passlib)
- **Broker tokens:** Fernet symmetric encryption

## Project Structure

```
backend/
  app/
    main.py              # FastAPI app, all routers registered
    worker.py            # Celery app config
    core/
      config.py          # Pydantic Settings (env vars)
      database.py        # Async SQLAlchemy engine + session
      auth.py            # JWT + bcrypt password hashing
      security.py        # Fernet encryption for broker tokens
    models/              # 16 SQLAlchemy models (User, Account, Holding, TaxLot, etc.)
    schemas/             # Pydantic request/response schemas
    api/                 # 18 FastAPI route modules
    services/            # 10 business logic modules
    brokers/
      base.py            # BrokerAdapter ABC
      schwab.py          # Schwab implementation
      registry.py        # Adapter factory
    tasks/
      sync.py            # Async broker sync task
  alembic/               # Database migrations
  requirements.txt
  .env.example

frontend/
  src/
    app/                 # Next.js App Router pages (12 routes)
    components/          # Navbar, AllocationChart, HealthScoreRing
    lib/
      api.ts             # Typed API client + 30+ TypeScript interfaces
      auth.ts            # useAuth hook with token-based redirect
```

## Dev Commands

### Prerequisites
```bash
brew services start postgresql@16
brew services start redis
```

### Backend
```bash
cd backend
source venv/bin/activate
cp .env.example .env  # fill in values

# Run server
PYTHONPATH=. uvicorn app.main:app --reload

# Run migrations
PYTHONPATH=. alembic upgrade head

# Create new migration
PYTHONPATH=. alembic revision --autogenerate -m "description"

# Verify backend compiles
PYTHONPATH=. python -c "from app.main import app; print('OK')"

# Celery worker
celery -A app.worker worker --loglevel=info
```

### Frontend
```bash
cd frontend
npm run dev      # dev server on :3000
npm run build    # production build + type check
```

### Database
```bash
# Connect
/opt/homebrew/opt/postgresql@16/bin/psql -d investing_tool

# Reset (destructive)
/opt/homebrew/opt/postgresql@16/bin/psql -d postgres -c "DROP DATABASE IF EXISTS investing_tool"
/opt/homebrew/opt/postgresql@16/bin/psql -d postgres -c "CREATE DATABASE investing_tool OWNER invest_user"
```

## Architecture Decisions

- **Broker-agnostic:** All broker logic goes through `BrokerAdapter` ABC. Business logic never imports broker-specific code directly.
- **3D stock classification:** Every holding is classified on Style (growth/value/blend) x Market Cap (large/mid/small) x Sector (11 GICS sectors). Drift detection and rebalancing work across all 3 dimensions.
- **Drift threshold:** 5% default. Alerts auto-adjust based on classification.
- **Health score:** Composite 0-100 from 4 components (diversification, drift, concentration, overlap), each worth 25 points.
- **Tax lot tracking:** Lot-level with FIFO/LIFO/HIGH_COST/LOW_COST/SPECIFIC_LOT/LOSS_HARVESTER strategies.
- **Auth flow:** Frontend stores JWT in localStorage. `useAuth` hook redirects to `/login` if no token. Backend validates via `Authorization: Bearer <token>` header.

## Key Patterns

- Backend API responses use Pydantic schemas; frontend mirrors them as TypeScript interfaces in `lib/api.ts`.
- All frontend pages are `"use client"` components that fetch data in `useEffect`.
- Currency formatting: `Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })`.
- Percentage values from the backend are decimals (0.15 = 15%). Frontend multiplies by 100 for display.
- Recharts Tooltip `formatter` must not type-annotate the `value` parameter (use `(value) =>` not `(value: number) =>`).

## Environment Variables (backend/.env)

```
DATABASE_URL=postgresql+asyncpg://invest_user:invest_pass@localhost:5432/investing_tool
REDIS_URL=redis://localhost:6379/0
SECRET_KEY=<random-string>
ENCRYPTION_KEY=<fernet-key>
SCHWAB_APP_KEY=<from-developer.schwab.com>
SCHWAB_APP_SECRET=<from-developer.schwab.com>
SCHWAB_REDIRECT_URI=http://localhost:8000/api/broker/schwab/callback
```

## What's Built (Epics 1-3, 6)

- Auth (register/login/JWT)
- Schwab broker adapter + OAuth flow
- Unified portfolio view across accounts
- 3D classification, drift detection, rebalancing
- Zone-based trading (support/resistance from pivot points)
- Tax strategy (LTCG countdown, tax-loss harvesting, wash sale tracking, lot-level sell optimization)
- Performance reporting (P&L, dividends, top gainers/losers)
- Portfolio consolidation (cross-account aggregation, overlap detection, fee analysis)
- What-if simulator
- Health score
- All frontend pages with charts

## Not Yet Built

- Buffered ETFs (Epic 4)
- Bonds (Epic 5)
- SnapTrade/Plaid adapter
- Real-time WebSocket streaming
- Push notifications
- Education system
- Tests
