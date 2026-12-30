# CLAUDE.md — Instructions for Claude Code

## What This Project Is
Personal investing tool — broker-agnostic portfolio management, tax strategy, and analysis.
Inspired by Volaren (YC F26) but more structured/dashboard-driven with an AI chat layer.

## Tech Stack
- **Frontend:** Next.js 14, TypeScript, Tailwind CSS, Recharts — in `frontend/`
- **Backend:** FastAPI, Python 3.13, async SQLAlchemy, PostgreSQL 16, Redis 7 — in `backend/`
- **AI:** Claude API (Anthropic) for portfolio advisor chat
- **Auth:** JWT (PyJWT) + bcrypt (direct import, NOT passlib)
- **Broker tokens:** Fernet encryption

## Commands
```bash
# Backend
cd backend && source venv/bin/activate
PYTHONPATH=. uvicorn app.main:app --reload          # API on :8000
PYTHONPATH=. alembic upgrade head                    # run migrations
PYTHONPATH=. alembic revision --autogenerate -m "x"  # new migration
PYTHONPATH=. python seed.py                          # seed demo data

# Frontend
cd frontend
npm run dev      # dev server on :3000
npm run build    # production build + type check

# Services (must be running)
brew services start postgresql@16
brew services start redis
```

## Code Conventions — FOLLOW THESE

### Backend
- All API routes go in `backend/app/api/<module>.py` and get registered in `main.py`
- Business logic goes in `backend/app/services/`, NOT in route handlers
- Models in `backend/app/models/`, Pydantic schemas in `backend/app/schemas/`
- Use async SQLAlchemy everywhere (AsyncSession, async def)
- Broker-specific code ONLY in `backend/app/brokers/`. Services use `BrokerAdapter` ABC.
- Password hashing: `import bcrypt` directly. Do NOT use passlib (broken with newer bcrypt).
- Config: use `from app.core.config import settings` — all env vars defined in Pydantic Settings

### Frontend
- All pages are `"use client"` components in `frontend/src/app/<route>/page.tsx`
- API client is `frontend/src/lib/api.ts` — add new endpoints and TypeScript interfaces there
- Keep backend response types and frontend interfaces in sync
- Percentages from backend are decimals (0.15 = 15%). Multiply by 100 for display.
- Recharts Tooltip formatter: do NOT type-annotate value param — `(value) =>` not `(value: number) =>`
- Use `Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })` for currency

### Database
- PostgreSQL connection: `/opt/homebrew/opt/postgresql@16/bin/psql -d investing_tool`
- DB user: `investing`, DB name: `investing_tool`
- Always create Alembic migrations for schema changes, never raw SQL

## Architecture — Key Decisions
- **3D classification:** Holdings classified on Style (growth/value/blend) x Cap (large/mid/small) x Sector (GICS). Drift and rebalancing work across all 3.
- **Health score:** 0-100 composite from diversification (25), drift (25), concentration (25), overlap (25)
- **Tax lots:** Lot-level tracking with FIFO/LIFO/HIGH_COST/LOW_COST/LOSS_HARVESTER strategies
- **Auth:** JWT in localStorage, `useAuth` hook redirects to /login, backend validates Bearer token

## Design Direction
- **Goal:** Dashboard-first with AI chat layer (like Volaren's conversational approach on top of structured data views)
- **Component library:** TBD — open to shadcn/ui or Tremor for polish
- **Current UI is placeholder** — expect significant iteration on design, layout, and flow
- When building UI, ask for design direction first rather than defaulting to generic Tailwind

## Environment Variables (backend/.env)
```
DATABASE_URL=postgresql+asyncpg://investing:investing_local@localhost:5432/investing_tool
REDIS_URL=redis://localhost:6379/0
SECRET_KEY=<random>
ENCRYPTION_KEY=<fernet-key>
ANTHROPIC_API_KEY=sk-ant-...
SCHWAB_CLIENT_ID=<from developer.schwab.com>
SCHWAB_CLIENT_SECRET=<from developer.schwab.com>
SCHWAB_REDIRECT_URI=http://localhost:8000/api/broker/schwab/callback
```

## What's Built
- Auth (register/login/JWT), Schwab broker adapter + OAuth
- Unified portfolio across accounts, 3D classification, drift detection, rebalancing
- Tax strategy (LTCG countdown, TLH, wash sales, lot-level sell optimization)
- Performance (P&L, dividends, gainers/losers), health score
- Consolidation (cross-account, overlaps, fees), what-if simulator
- 12 frontend pages with charts, seed script with demo data

## Onboarding Flow
- After first login (no risk profile exists), user enters a **conversational onboarding**
- AI-driven chat that asks 10-15 questions to build a risk profile
- Conversational tone, not a clinical form — feels like talking to an advisor
- Questions cover: age, goals, timeline, income, risk comfort, loss reaction, experience, tax situation, existing assets, management style preference
- At the end, generates a risk profile + target allocation and redirects to dashboard
- This is the FIRST thing a new user sees — not the dashboard

## What's NOT Built Yet
- AI chat/agent layer (in progress)
- Conversational risk profile onboarding (in progress)
- Buffered ETFs, Bonds
- SnapTrade/Plaid adapter
- WebSocket streaming, push notifications
- Education system
- Tests

## Demo Login
Email: `demo@example.com` / Password: `demo1234`
