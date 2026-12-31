from collections import defaultdict

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.holding import Holding
from app.models.account import Account
from app.schemas.holding import PortfolioSummary

router = APIRouter()


@router.get("/summary", response_model=PortfolioSummary)
async def portfolio_summary(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Holding).where(Holding.user_id == user.id))
    holdings = result.scalars().all()

    # Include cash from accounts in total
    acct_result = await db.execute(select(Account).where(Account.user_id == user.id))
    accounts = acct_result.scalars().all()
    total_cash = sum(float(a.cash_balance) for a in accounts)

    total_mv = sum(float(h.market_value) for h in holdings) + total_cash
    total_gain = sum(float(h.unrealized_gain) for h in holdings)
    total_cost = sum(float(h.avg_cost_basis) * float(h.quantity) for h in holdings)

    style_breakdown: dict[str, float] = defaultdict(float)
    cap_breakdown: dict[str, float] = defaultdict(float)
    sector_breakdown: dict[str, float] = defaultdict(float)

    for h in holdings:
        mv = float(h.market_value)
        if h.style:
            style_breakdown[h.style] += mv
        if h.market_cap:
            cap_breakdown[h.market_cap] += mv
        if h.sector:
            sector_breakdown[h.sector] += mv

    def to_pct(d: dict[str, float]) -> dict[str, float]:
        if total_mv == 0:
            return {}
        return {k: round(v / total_mv, 4) for k, v in d.items()}

    return PortfolioSummary(
        total_market_value=total_mv,
        total_unrealized_gain=total_gain,
        total_unrealized_gain_pct=round(total_gain / total_cost, 4) if total_cost else 0,
        holdings_count=len(holdings),
        style_breakdown=to_pct(style_breakdown),
        cap_breakdown=to_pct(cap_breakdown),
        sector_breakdown=to_pct(sector_breakdown),
    )
