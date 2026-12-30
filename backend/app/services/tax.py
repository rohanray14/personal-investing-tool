"""Tax strategy services: LTCG countdown, tax-loss harvesting, wash sale tracking."""

from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tax_lot import TaxLot
from app.models.holding import Holding
from app.models.wash_sale_window import WashSaleWindow

LONG_TERM_DAYS = 365


@dataclass
class LTCGCountdown:
    ticker: str
    lot_id: str
    acquired_date: date
    days_held: int
    days_until_long_term: int
    is_long_term: bool
    unrealized_gain: float
    quantity: float
    cost_basis_per_share: float


@dataclass
class TaxLossCandidate:
    ticker: str
    holding_id: str
    unrealized_loss: float
    market_value: float
    cost_basis: float
    is_long_term: bool
    has_wash_sale_risk: bool
    wash_sale_window_end: date | None


@dataclass
class TaxImpactPreview:
    ticker: str
    quantity_to_sell: float
    proceeds: float
    cost_basis: float
    gain_loss: float
    is_long_term: bool
    estimated_tax: float
    effective_rate: float


@dataclass
class SellOptimization:
    strategy: str  # "minimize_tax", "maximize_loss", "fifo"
    lots: list[dict]
    total_proceeds: float
    total_cost_basis: float
    total_gain_loss: float
    estimated_tax: float


# Tax rates (simplified 2024)
SHORT_TERM_RATE = 0.32  # Assuming 32% marginal bracket
LONG_TERM_RATE = 0.15


async def get_ltcg_countdowns(user_id, db: AsyncSession) -> list[LTCGCountdown]:
    result = await db.execute(
        select(TaxLot).where(TaxLot.user_id == user_id).order_by(TaxLot.acquired_date)
    )
    lots = result.scalars().all()
    today = date.today()
    countdowns = []

    for lot in lots:
        days_held = (today - lot.acquired_date).days
        days_until_lt = max(0, LONG_TERM_DAYS - days_held)
        is_lt = days_held >= LONG_TERM_DAYS

        countdowns.append(LTCGCountdown(
            ticker=lot.ticker,
            lot_id=str(lot.id),
            acquired_date=lot.acquired_date,
            days_held=days_held,
            days_until_long_term=days_until_lt,
            is_long_term=is_lt,
            unrealized_gain=float(lot.unrealized_gain),
            quantity=float(lot.quantity),
            cost_basis_per_share=float(lot.cost_basis_per_share),
        ))

    return countdowns


async def find_tax_loss_candidates(user_id, db: AsyncSession) -> list[TaxLossCandidate]:
    result = await db.execute(
        select(Holding).where(
            Holding.user_id == user_id,
            Holding.unrealized_gain < 0,
        )
    )
    holdings = result.scalars().all()

    # Get active wash sale windows
    today = date.today()
    ws_result = await db.execute(
        select(WashSaleWindow).where(
            WashSaleWindow.user_id == user_id,
            WashSaleWindow.is_active == True,
            WashSaleWindow.window_end >= today,
        )
    )
    wash_windows = {w.ticker: w for w in ws_result.scalars().all()}

    candidates = []
    for h in holdings:
        loss = float(h.unrealized_gain)  # negative
        if loss >= -10:  # skip tiny losses
            continue

        ws = wash_windows.get(h.ticker)
        candidates.append(TaxLossCandidate(
            ticker=h.ticker,
            holding_id=str(h.id),
            unrealized_loss=loss,
            market_value=float(h.market_value),
            cost_basis=float(h.avg_cost_basis) * float(h.quantity),
            is_long_term=True,  # simplified; would check lots
            has_wash_sale_risk=ws is not None,
            wash_sale_window_end=ws.window_end if ws else None,
        ))

    # Sort by largest loss first
    candidates.sort(key=lambda c: c.unrealized_loss)
    return candidates


async def preview_tax_impact(
    user_id,
    ticker: str,
    quantity: float,
    current_price: float,
    db: AsyncSession,
) -> TaxImpactPreview:
    # Get lots for this ticker, oldest first (FIFO default)
    result = await db.execute(
        select(TaxLot).where(
            TaxLot.user_id == user_id,
            TaxLot.ticker == ticker,
        ).order_by(TaxLot.acquired_date)
    )
    lots = result.scalars().all()

    remaining = quantity
    total_cost = 0.0
    is_long_term = True
    today = date.today()

    for lot in lots:
        if remaining <= 0:
            break
        lot_qty = float(lot.quantity)
        sell_qty = min(remaining, lot_qty)
        total_cost += sell_qty * float(lot.cost_basis_per_share)
        if (today - lot.acquired_date).days < LONG_TERM_DAYS:
            is_long_term = False
        remaining -= sell_qty

    proceeds = quantity * current_price
    gain_loss = proceeds - total_cost
    rate = LONG_TERM_RATE if is_long_term else SHORT_TERM_RATE
    estimated_tax = max(0, gain_loss * rate)

    return TaxImpactPreview(
        ticker=ticker,
        quantity_to_sell=quantity,
        proceeds=round(proceeds, 2),
        cost_basis=round(total_cost, 2),
        gain_loss=round(gain_loss, 2),
        is_long_term=is_long_term,
        estimated_tax=round(estimated_tax, 2),
        effective_rate=round(rate, 4),
    )


async def optimize_sell_lots(
    user_id,
    ticker: str,
    quantity: float,
    current_price: float,
    strategy: str,
    db: AsyncSession,
) -> SellOptimization:
    result = await db.execute(
        select(TaxLot).where(
            TaxLot.user_id == user_id,
            TaxLot.ticker == ticker,
        ).order_by(TaxLot.acquired_date)
    )
    lots = list(result.scalars().all())
    today = date.today()

    if strategy == "minimize_tax":
        # Sell long-term lots first, then highest cost basis
        lots.sort(key=lambda l: (
            0 if (today - l.acquired_date).days >= LONG_TERM_DAYS else 1,
            -float(l.cost_basis_per_share),
        ))
    elif strategy == "maximize_loss":
        # Sell highest cost basis first (most loss / least gain)
        lots.sort(key=lambda l: -float(l.cost_basis_per_share))
    # else FIFO (already sorted by acquired_date)

    selected_lots = []
    remaining = quantity
    total_cost = 0.0

    for lot in lots:
        if remaining <= 0:
            break
        lot_qty = float(lot.quantity)
        sell_qty = min(remaining, lot_qty)
        cost = sell_qty * float(lot.cost_basis_per_share)
        total_cost += cost
        is_lt = (today - lot.acquired_date).days >= LONG_TERM_DAYS

        selected_lots.append({
            "lot_id": str(lot.id),
            "acquired_date": lot.acquired_date.isoformat(),
            "quantity": sell_qty,
            "cost_basis_per_share": float(lot.cost_basis_per_share),
            "total_cost": round(cost, 2),
            "is_long_term": is_lt,
        })
        remaining -= sell_qty

    proceeds = quantity * current_price
    gain_loss = proceeds - total_cost

    # Calculate blended tax
    tax = 0.0
    for sl in selected_lots:
        lot_proceeds = sl["quantity"] * current_price
        lot_gain = lot_proceeds - sl["total_cost"]
        rate = LONG_TERM_RATE if sl["is_long_term"] else SHORT_TERM_RATE
        tax += max(0, lot_gain * rate)

    return SellOptimization(
        strategy=strategy,
        lots=selected_lots,
        total_proceeds=round(proceeds, 2),
        total_cost_basis=round(total_cost, 2),
        total_gain_loss=round(gain_loss, 2),
        estimated_tax=round(tax, 2),
    )


async def record_wash_sale_window(user_id, ticker: str, sold_date: date, loss_amount: float, db: AsyncSession):
    window = WashSaleWindow(
        user_id=user_id,
        ticker=ticker,
        sold_date=sold_date,
        loss_amount=loss_amount,
        window_start=sold_date - timedelta(days=30),
        window_end=sold_date + timedelta(days=30),
    )
    db.add(window)
    await db.commit()


async def check_wash_sale_risk(user_id, ticker: str, db: AsyncSession) -> dict | None:
    today = date.today()
    result = await db.execute(
        select(WashSaleWindow).where(
            WashSaleWindow.user_id == user_id,
            WashSaleWindow.ticker == ticker,
            WashSaleWindow.is_active == True,
            WashSaleWindow.window_start <= today,
            WashSaleWindow.window_end >= today,
        )
    )
    ws = result.scalar_one_or_none()
    if ws:
        return {
            "ticker": ticker,
            "sold_date": ws.sold_date.isoformat(),
            "loss_amount": float(ws.loss_amount),
            "window_end": ws.window_end.isoformat(),
            "days_remaining": (ws.window_end - today).days,
        }
    return None
