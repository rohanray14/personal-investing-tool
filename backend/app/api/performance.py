from dataclasses import asdict

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.services.performance import get_performance_report, get_dividend_summary
from app.services.health_score import calculate_health_score

router = APIRouter()


@router.get("/report")
async def performance_report(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    report = await get_performance_report(user.id, db)
    return {
        "total_market_value": report.total_market_value,
        "total_cost_basis": report.total_cost_basis,
        "total_unrealized_gain": report.total_unrealized_gain,
        "total_unrealized_gain_pct": report.total_unrealized_gain_pct,
        "total_cash": report.total_cash,
        "total_portfolio_value": report.total_portfolio_value,
        "holdings": [asdict(h) for h in report.holdings],
        "top_gainers": [asdict(h) for h in report.top_gainers],
        "top_losers": [asdict(h) for h in report.top_losers],
        "dividend_income": report.dividend_income,
    }


@router.get("/dividends")
async def dividends(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await get_dividend_summary(user.id, db)


@router.get("/health-score")
async def health_score(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    score = await calculate_health_score(user.id, db)
    return asdict(score)
