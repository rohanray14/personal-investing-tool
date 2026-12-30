"""Drift detection: compare current allocation vs target."""

from dataclasses import dataclass
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.holding import Holding
from app.models.target_allocation import TargetAllocation

DRIFT_THRESHOLD = 0.05  # 5% drift triggers alert


@dataclass
class DriftItem:
    dimension: str  # "style", "cap", "sector"
    category: str   # "growth", "large", "tech", etc.
    target_pct: float
    actual_pct: float
    drift_pct: float
    is_over: bool


@dataclass
class DriftReport:
    total_market_value: float
    items: list[DriftItem]
    max_drift: float
    needs_rebalance: bool


async def calculate_drift(user_id, db: AsyncSession) -> DriftReport:
    # Get holdings
    result = await db.execute(select(Holding).where(Holding.user_id == user_id))
    holdings = result.scalars().all()

    # Get target allocation
    result = await db.execute(select(TargetAllocation).where(TargetAllocation.user_id == user_id))
    target = result.scalar_one_or_none()

    total_mv = sum(float(h.market_value) for h in holdings)
    if total_mv == 0 or not target:
        return DriftReport(total_market_value=0, items=[], max_drift=0, needs_rebalance=False)

    # Calculate actual allocations
    style_actual: dict[str, float] = defaultdict(float)
    cap_actual: dict[str, float] = defaultdict(float)
    sector_actual: dict[str, float] = defaultdict(float)

    for h in holdings:
        mv = float(h.market_value)
        if h.style:
            style_actual[h.style] += mv
        if h.market_cap:
            cap_actual[h.market_cap] += mv
        if h.sector:
            sector_actual[h.sector] += mv

    items: list[DriftItem] = []

    # Style drift
    style_targets = {
        "growth": float(target.style_growth),
        "value": float(target.style_value),
        "hybrid": float(target.style_hybrid),
    }
    for cat, target_pct in style_targets.items():
        actual_pct = style_actual.get(cat, 0) / total_mv if total_mv else 0
        drift = actual_pct - target_pct
        items.append(DriftItem(
            dimension="style", category=cat,
            target_pct=round(target_pct, 4), actual_pct=round(actual_pct, 4),
            drift_pct=round(drift, 4), is_over=drift > 0,
        ))

    # Cap drift
    cap_targets = {
        "large": float(target.cap_large),
        "mid": float(target.cap_mid),
        "small": float(target.cap_small),
    }
    for cat, target_pct in cap_targets.items():
        actual_pct = cap_actual.get(cat, 0) / total_mv if total_mv else 0
        drift = actual_pct - target_pct
        items.append(DriftItem(
            dimension="cap", category=cat,
            target_pct=round(target_pct, 4), actual_pct=round(actual_pct, 4),
            drift_pct=round(drift, 4), is_over=drift > 0,
        ))

    # Sector drift
    sector_targets = target.sectors or {}
    all_sectors = set(list(sector_actual.keys()) + list(sector_targets.keys()))
    for cat in all_sectors:
        target_pct = sector_targets.get(cat, 0)
        actual_pct = sector_actual.get(cat, 0) / total_mv if total_mv else 0
        drift = actual_pct - target_pct
        items.append(DriftItem(
            dimension="sector", category=cat,
            target_pct=round(target_pct, 4), actual_pct=round(actual_pct, 4),
            drift_pct=round(drift, 4), is_over=drift > 0,
        ))

    max_drift = max(abs(i.drift_pct) for i in items) if items else 0

    return DriftReport(
        total_market_value=total_mv,
        items=items,
        max_drift=round(max_drift, 4),
        needs_rebalance=max_drift >= DRIFT_THRESHOLD,
    )
