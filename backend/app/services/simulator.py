"""What-if simulator: preview impact of hypothetical trades on portfolio allocation."""

from dataclasses import dataclass
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.holding import Holding
from app.models.target_allocation import TargetAllocation
from app.models.stock_metadata import StockMetadata


@dataclass
class SimulatedTrade:
    ticker: str
    action: str  # "buy" or "sell"
    quantity: float
    price: float


@dataclass
class SimulationResult:
    before: dict
    after: dict
    trades: list[dict]
    drift_before: float
    drift_after: float
    improvement: bool


async def simulate_trades(
    user_id,
    trades: list[SimulatedTrade],
    db: AsyncSession,
) -> SimulationResult:
    # Get current holdings
    result = await db.execute(select(Holding).where(Holding.user_id == user_id))
    holdings = result.scalars().all()

    # Get target allocation
    result = await db.execute(select(TargetAllocation).where(TargetAllocation.user_id == user_id))
    target = result.scalar_one_or_none()

    # Build current portfolio snapshot
    portfolio: dict[str, dict] = {}
    for h in holdings:
        portfolio[h.ticker] = {
            "quantity": float(h.quantity),
            "price": float(h.current_price),
            "market_value": float(h.market_value),
            "style": h.style,
            "market_cap": h.market_cap,
            "sector": h.sector,
        }

    # Calculate before state
    before_mv = sum(p["market_value"] for p in portfolio.values())
    before_breakdown = _calc_breakdown(portfolio, before_mv)

    # Apply simulated trades
    sim_portfolio = {k: dict(v) for k, v in portfolio.items()}
    trade_details = []

    for trade in trades:
        ticker = trade.ticker
        if ticker not in sim_portfolio:
            # Look up metadata for new position
            meta_result = await db.execute(
                select(StockMetadata).where(StockMetadata.ticker == ticker)
            )
            meta = meta_result.scalar_one_or_none()
            sim_portfolio[ticker] = {
                "quantity": 0,
                "price": trade.price,
                "market_value": 0,
                "style": meta.style if meta else None,
                "market_cap": meta.market_cap_category if meta else None,
                "sector": meta.sector if meta else None,
            }

        if trade.action == "buy":
            sim_portfolio[ticker]["quantity"] += trade.quantity
        else:
            sim_portfolio[ticker]["quantity"] = max(0, sim_portfolio[ticker]["quantity"] - trade.quantity)

        sim_portfolio[ticker]["market_value"] = sim_portfolio[ticker]["quantity"] * trade.price
        trade_details.append({
            "ticker": ticker,
            "action": trade.action,
            "quantity": trade.quantity,
            "price": trade.price,
            "value": round(trade.quantity * trade.price, 2),
        })

    # Remove zero positions
    sim_portfolio = {k: v for k, v in sim_portfolio.items() if v["quantity"] > 0}

    after_mv = sum(p["market_value"] for p in sim_portfolio.values())
    after_breakdown = _calc_breakdown(sim_portfolio, after_mv)

    # Calculate drift
    drift_before = _calc_max_drift(before_breakdown, target) if target else 0
    drift_after = _calc_max_drift(after_breakdown, target) if target else 0

    return SimulationResult(
        before=before_breakdown,
        after=after_breakdown,
        trades=trade_details,
        drift_before=round(drift_before, 4),
        drift_after=round(drift_after, 4),
        improvement=drift_after < drift_before,
    )


def _calc_breakdown(portfolio: dict, total_mv: float) -> dict:
    style = defaultdict(float)
    cap = defaultdict(float)
    sector = defaultdict(float)

    for p in portfolio.values():
        mv = p["market_value"]
        if p.get("style"):
            style[p["style"]] += mv
        if p.get("market_cap"):
            cap[p["market_cap"]] += mv
        if p.get("sector"):
            sector[p["sector"]] += mv

    def to_pct(d):
        return {k: round(v / total_mv, 4) for k, v in d.items()} if total_mv else {}

    return {
        "total_market_value": round(total_mv, 2),
        "style": to_pct(style),
        "cap": to_pct(cap),
        "sector": to_pct(sector),
    }


def _calc_max_drift(breakdown: dict, target) -> float:
    max_drift = 0.0

    style_targets = {"growth": float(target.style_growth), "value": float(target.style_value), "hybrid": float(target.style_hybrid)}
    for cat, t in style_targets.items():
        actual = breakdown["style"].get(cat, 0)
        max_drift = max(max_drift, abs(actual - t))

    cap_targets = {"large": float(target.cap_large), "mid": float(target.cap_mid), "small": float(target.cap_small)}
    for cat, t in cap_targets.items():
        actual = breakdown["cap"].get(cat, 0)
        max_drift = max(max_drift, abs(actual - t))

    return max_drift
