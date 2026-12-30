"""Rebalance engine: generate buy/sell suggestions to reach target allocation."""

from dataclasses import dataclass
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.holding import Holding
from app.models.target_allocation import TargetAllocation
from app.services.drift import calculate_drift, DRIFT_THRESHOLD


@dataclass
class RebalanceSuggestion:
    ticker: str
    action: str  # "buy" or "sell"
    reason: str
    current_value: float
    suggested_change: float  # dollar amount
    dimension: str  # which dimension is driving this
    category: str


async def generate_rebalance_suggestions(user_id, db: AsyncSession) -> list[RebalanceSuggestion]:
    drift_report = await calculate_drift(user_id, db)
    if not drift_report.needs_rebalance:
        return []

    result = await db.execute(select(Holding).where(Holding.user_id == user_id))
    holdings = result.scalars().all()

    total_mv = drift_report.total_market_value
    if total_mv == 0:
        return []

    # Group holdings by their categories
    holdings_by_style: dict[str, list[Holding]] = defaultdict(list)
    holdings_by_cap: dict[str, list[Holding]] = defaultdict(list)
    holdings_by_sector: dict[str, list[Holding]] = defaultdict(list)

    for h in holdings:
        if h.style:
            holdings_by_style[h.style].append(h)
        if h.market_cap:
            holdings_by_cap[h.market_cap].append(h)
        if h.sector:
            holdings_by_sector[h.sector].append(h)

    suggestions: list[RebalanceSuggestion] = []

    for item in drift_report.items:
        if abs(item.drift_pct) < DRIFT_THRESHOLD:
            continue

        dollar_drift = item.drift_pct * total_mv

        if item.dimension == "style":
            group = holdings_by_style.get(item.category, [])
        elif item.dimension == "cap":
            group = holdings_by_cap.get(item.category, [])
        else:
            group = holdings_by_sector.get(item.category, [])

        if item.is_over and group:
            # Over-allocated: suggest selling from this group
            # Distribute sell across holdings proportionally
            group_mv = sum(float(h.market_value) for h in group)
            for h in group:
                share = float(h.market_value) / group_mv if group_mv else 0
                sell_amount = abs(dollar_drift) * share
                if sell_amount > 10:  # min $10 trade
                    suggestions.append(RebalanceSuggestion(
                        ticker=h.ticker,
                        action="sell",
                        reason=f"{item.category} {item.dimension} is {abs(item.drift_pct)*100:.1f}% over target",
                        current_value=float(h.market_value),
                        suggested_change=round(-sell_amount, 2),
                        dimension=item.dimension,
                        category=item.category,
                    ))
        elif not item.is_over:
            # Under-allocated: suggest buying more in this category
            if group:
                # Buy more of existing holdings in this category
                group_mv = sum(float(h.market_value) for h in group)
                for h in group:
                    share = float(h.market_value) / group_mv if group_mv else 0
                    buy_amount = abs(dollar_drift) * share
                    if buy_amount > 10:
                        suggestions.append(RebalanceSuggestion(
                            ticker=h.ticker,
                            action="buy",
                            reason=f"{item.category} {item.dimension} is {abs(item.drift_pct)*100:.1f}% under target",
                            current_value=float(h.market_value),
                            suggested_change=round(buy_amount, 2),
                            dimension=item.dimension,
                            category=item.category,
                        ))

    # Deduplicate by ticker — combine suggestions
    combined: dict[str, RebalanceSuggestion] = {}
    for s in suggestions:
        key = f"{s.ticker}_{s.action}"
        if key in combined:
            combined[key].suggested_change += s.suggested_change
            combined[key].reason += f"; {s.reason}"
        else:
            combined[key] = s

    return list(combined.values())
