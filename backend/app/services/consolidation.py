"""Portfolio consolidation: cross-account view, overlap detection, unified rebalancing."""

from dataclasses import dataclass
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.holding import Holding
from app.models.account import Account


@dataclass
class ConsolidatedPosition:
    ticker: str
    total_quantity: float
    total_market_value: float
    avg_cost_basis: float
    unrealized_gain: float
    unrealized_gain_pct: float
    accounts: list[dict]  # [{account_id, account_type, quantity, market_value}]
    style: str | None
    market_cap: str | None
    sector: str | None
    weight_pct: float


@dataclass
class OverlapItem:
    ticker: str
    account_count: int
    accounts: list[dict]
    total_market_value: float
    suggestion: str


@dataclass
class FeeAnalysis:
    total_estimated_annual_fees: float
    accounts: list[dict]


async def get_consolidated_positions(user_id, db: AsyncSession) -> list[ConsolidatedPosition]:
    result = await db.execute(select(Holding).where(Holding.user_id == user_id))
    holdings = result.scalars().all()

    acct_result = await db.execute(select(Account).where(Account.user_id == user_id))
    accounts = {a.id: a for a in acct_result.scalars().all()}

    # Group by ticker
    by_ticker: dict[str, list[Holding]] = defaultdict(list)
    for h in holdings:
        by_ticker[h.ticker].append(h)

    total_mv = sum(float(h.market_value) for h in holdings)
    positions = []

    for ticker, group in by_ticker.items():
        total_qty = sum(float(h.quantity) for h in group)
        total_value = sum(float(h.market_value) for h in group)
        total_cost = sum(float(h.avg_cost_basis) * float(h.quantity) for h in group)
        gain = total_value - total_cost

        acct_details = []
        for h in group:
            acct = accounts.get(h.account_id)
            acct_details.append({
                "account_id": str(h.account_id),
                "account_type": acct.account_type if acct else "unknown",
                "account_name": acct.account_name if acct else None,
                "quantity": float(h.quantity),
                "market_value": float(h.market_value),
            })

        first = group[0]
        positions.append(ConsolidatedPosition(
            ticker=ticker,
            total_quantity=round(total_qty, 6),
            total_market_value=round(total_value, 2),
            avg_cost_basis=round(total_cost / total_qty, 4) if total_qty else 0,
            unrealized_gain=round(gain, 2),
            unrealized_gain_pct=round(gain / total_cost, 4) if total_cost else 0,
            accounts=acct_details,
            style=first.style,
            market_cap=first.market_cap,
            sector=first.sector,
            weight_pct=round(total_value / total_mv, 4) if total_mv else 0,
        ))

    positions.sort(key=lambda p: p.total_market_value, reverse=True)
    return positions


async def detect_overlaps(user_id, db: AsyncSession) -> list[OverlapItem]:
    positions = await get_consolidated_positions(user_id, db)
    overlaps = []

    for pos in positions:
        if len(pos.accounts) > 1:
            # Determine suggestion based on account types
            account_types = [a["account_type"] for a in pos.accounts]
            has_taxable = any(t == "taxable" for t in account_types)
            has_ira = any(t in ("roth_ira", "traditional_ira") for t in account_types)

            if has_taxable and has_ira:
                suggestion = f"Consider consolidating {pos.ticker} into one account to simplify management. Tax-advantaged accounts may be better for high-growth holdings."
            else:
                suggestion = f"{pos.ticker} is held in {len(pos.accounts)} accounts. Consider consolidating to reduce complexity."

            overlaps.append(OverlapItem(
                ticker=pos.ticker,
                account_count=len(pos.accounts),
                accounts=pos.accounts,
                total_market_value=pos.total_market_value,
                suggestion=suggestion,
            ))

    overlaps.sort(key=lambda o: o.total_market_value, reverse=True)
    return overlaps


async def analyze_fees(user_id, db: AsyncSession) -> FeeAnalysis:
    acct_result = await db.execute(select(Account).where(Account.user_id == user_id))
    accounts = acct_result.scalars().all()

    # Estimate fees per account based on account type
    # In reality, would pull from broker data
    FEE_ESTIMATES = {
        "taxable": 0.0,  # Most brokers: $0 for stocks
        "roth_ira": 0.0,
        "traditional_ira": 0.0,
        "401k": 0.005,  # 0.5% typical 401k fee
        "rollover": 0.0,
    }

    total_fees = 0.0
    account_fees = []

    for acct in accounts:
        fee_rate = FEE_ESTIMATES.get(acct.account_type, 0.001)
        annual_fee = float(acct.total_value) * fee_rate
        total_fees += annual_fee
        account_fees.append({
            "account_id": str(acct.id),
            "account_type": acct.account_type,
            "account_name": acct.account_name,
            "total_value": float(acct.total_value),
            "estimated_fee_rate": fee_rate,
            "estimated_annual_fee": round(annual_fee, 2),
        })

    return FeeAnalysis(
        total_estimated_annual_fees=round(total_fees, 2),
        accounts=account_fees,
    )
