from dataclasses import asdict

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.services.tax import (
    get_ltcg_countdowns,
    find_tax_loss_candidates,
    preview_tax_impact,
    optimize_sell_lots,
    check_wash_sale_risk,
)

router = APIRouter()


@router.get("/ltcg-countdown")
async def ltcg_countdown(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    countdowns = await get_ltcg_countdowns(user.id, db)
    return [asdict(c) for c in countdowns]


@router.get("/tax-loss-candidates")
async def tax_loss_candidates(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    candidates = await find_tax_loss_candidates(user.id, db)
    return [asdict(c) for c in candidates]


class TaxImpactRequest(BaseModel):
    ticker: str
    quantity: float
    current_price: float


@router.post("/tax-impact-preview")
async def tax_impact_preview(
    body: TaxImpactRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await preview_tax_impact(user.id, body.ticker, body.quantity, body.current_price, db)
    return asdict(result)


class SellOptimizeRequest(BaseModel):
    ticker: str
    quantity: float
    current_price: float
    strategy: str = "minimize_tax"  # minimize_tax, maximize_loss, fifo


@router.post("/optimize-sell")
async def optimize_sell(
    body: SellOptimizeRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await optimize_sell_lots(user.id, body.ticker, body.quantity, body.current_price, body.strategy, db)
    return asdict(result)


@router.get("/wash-sale-check/{ticker}")
async def wash_sale_check(
    ticker: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await check_wash_sale_risk(user.id, ticker.upper(), db)
    return result or {"ticker": ticker.upper(), "has_wash_sale_risk": False}
