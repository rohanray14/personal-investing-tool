"""Portfolio performance tracking and analytics."""

from dataclasses import dataclass
from collections import defaultdict

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.holding import Holding
from app.models.transaction import Transaction
from app.models.account import Account


@dataclass
class HoldingPerformance:
    ticker: str
    quantity: float
    avg_cost_basis: float
    current_price: float
    market_value: float
    total_cost: float
    unrealized_gain: float
    unrealized_gain_pct: float
    weight_pct: float
    style: str | None
    market_cap: str | None
    sector: str | None


@dataclass
class PortfolioPerformanceReport:
    total_market_value: float
    total_cost_basis: float
    total_unrealized_gain: float
    total_unrealized_gain_pct: float
    total_cash: float
    total_portfolio_value: float
    holdings: list[HoldingPerformance]
    top_gainers: list[HoldingPerformance]
    top_losers: list[HoldingPerformance]
    dividend_income: float


async def get_performance_report(user_id, db: AsyncSession) -> PortfolioPerformanceReport:
    # Holdings
    result = await db.execute(select(Holding).where(Holding.user_id == user_id))
    holdings = result.scalars().all()

    # Cash
    acct_result = await db.execute(select(Account).where(Account.user_id == user_id))
    accounts = acct_result.scalars().all()
    total_cash = sum(float(a.cash_balance) for a in accounts)

    # Dividend income
    div_result = await db.execute(
        select(func.coalesce(func.sum(Transaction.total_amount), 0)).where(
            Transaction.user_id == user_id,
            Transaction.type == "dividend",
        )
    )
    dividend_income = float(div_result.scalar())

    total_mv = sum(float(h.market_value) for h in holdings)
    total_cost = sum(float(h.avg_cost_basis) * float(h.quantity) for h in holdings)
    total_gain = total_mv - total_cost

    perf_holdings = []
    for h in holdings:
        cost = float(h.avg_cost_basis) * float(h.quantity)
        gain = float(h.market_value) - cost
        perf_holdings.append(HoldingPerformance(
            ticker=h.ticker,
            quantity=float(h.quantity),
            avg_cost_basis=float(h.avg_cost_basis),
            current_price=float(h.current_price),
            market_value=float(h.market_value),
            total_cost=round(cost, 2),
            unrealized_gain=round(gain, 2),
            unrealized_gain_pct=round(gain / cost, 4) if cost else 0,
            weight_pct=round(float(h.market_value) / total_mv, 4) if total_mv else 0,
            style=h.style,
            market_cap=h.market_cap,
            sector=h.sector,
        ))

    sorted_by_gain = sorted(perf_holdings, key=lambda h: h.unrealized_gain_pct, reverse=True)

    return PortfolioPerformanceReport(
        total_market_value=round(total_mv, 2),
        total_cost_basis=round(total_cost, 2),
        total_unrealized_gain=round(total_gain, 2),
        total_unrealized_gain_pct=round(total_gain / total_cost, 4) if total_cost else 0,
        total_cash=round(total_cash, 2),
        total_portfolio_value=round(total_mv + total_cash, 2),
        holdings=perf_holdings,
        top_gainers=sorted_by_gain[:5],
        top_losers=sorted_by_gain[-5:][::-1] if len(sorted_by_gain) > 5 else [],
        dividend_income=round(dividend_income, 2),
    )


async def get_dividend_summary(user_id, db: AsyncSession) -> list[dict]:
    result = await db.execute(
        select(
            Transaction.ticker,
            func.sum(Transaction.total_amount).label("total"),
            func.count().label("count"),
        ).where(
            Transaction.user_id == user_id,
            Transaction.type == "dividend",
        ).group_by(Transaction.ticker).order_by(func.sum(Transaction.total_amount).desc())
    )
    return [
        {"ticker": row.ticker, "total_dividends": round(float(row.total), 2), "payment_count": row.count}
        for row in result.all()
    ]
