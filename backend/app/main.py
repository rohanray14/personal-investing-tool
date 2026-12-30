from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api import (
    auth, accounts, holdings, portfolio, risk_profile, watchlist,
    alerts, orders, broker_oauth, snaptrade_oauth, drift, zones, tax,
    performance, consolidation, simulator, news, automation, search, chat,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield


app = FastAPI(
    title="Personal Investing Tool",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Auth & core
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(broker_oauth.router, prefix="/api/broker", tags=["broker"])
app.include_router(snaptrade_oauth.router, prefix="/api/snaptrade", tags=["snaptrade"])
app.include_router(accounts.router, prefix="/api/accounts", tags=["accounts"])
app.include_router(holdings.router, prefix="/api/holdings", tags=["holdings"])
app.include_router(search.router, prefix="/api/search", tags=["search"])
app.include_router(news.router, prefix="/api/news", tags=["news"])

# Portfolio & analysis
app.include_router(portfolio.router, prefix="/api/portfolio", tags=["portfolio"])
app.include_router(drift.router, prefix="/api/portfolio", tags=["drift"])
app.include_router(performance.router, prefix="/api/performance", tags=["performance"])
app.include_router(consolidation.router, prefix="/api/consolidation", tags=["consolidation"])
app.include_router(simulator.router, prefix="/api/simulator", tags=["simulator"])

# Risk & automation
app.include_router(risk_profile.router, prefix="/api/risk-profile", tags=["risk-profile"])
app.include_router(automation.router, prefix="/api/automation", tags=["automation"])

# Trading
app.include_router(watchlist.router, prefix="/api/watchlist", tags=["watchlist"])
app.include_router(alerts.router, prefix="/api/alerts", tags=["alerts"])
app.include_router(orders.router, prefix="/api/orders", tags=["orders"])
app.include_router(zones.router, prefix="/api/zones", tags=["zones"])

# Tax
app.include_router(tax.router, prefix="/api/tax", tags=["tax"])

# AI Chat
app.include_router(chat.router, prefix="/api/chat", tags=["chat"])


@app.get("/api/health")
async def health():
    return {"status": "ok"}
