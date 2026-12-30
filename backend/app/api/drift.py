from dataclasses import asdict

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.services.drift import calculate_drift
from app.services.rebalance import generate_rebalance_suggestions

router = APIRouter()


@router.get("/drift")
async def get_drift(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    report = await calculate_drift(user.id, db)
    return {
        "total_market_value": report.total_market_value,
        "max_drift": report.max_drift,
        "needs_rebalance": report.needs_rebalance,
        "items": [asdict(i) for i in report.items],
    }


@router.get("/rebalance-suggestions")
async def get_rebalance_suggestions(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    suggestions = await generate_rebalance_suggestions(user.id, db)
    return [asdict(s) for s in suggestions]
