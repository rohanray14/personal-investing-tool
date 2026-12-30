"""Support/Resistance zone detection using price history pivot points."""

from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.zone import Zone

ZONE_TOLERANCE = 0.02  # 2% price tolerance for zone clustering
MIN_TOUCHES = 2


@dataclass
class ZoneCheck:
    ticker: str
    current_price: float
    nearest_support: dict | None
    nearest_resistance: dict | None
    in_zone: str | None  # "support", "resistance", or None
    distance_to_support_pct: float | None
    distance_to_resistance_pct: float | None


def detect_zones_from_candles(ticker: str, candles: list[dict]) -> list[dict]:
    """Detect support/resistance zones from OHLC candle data.

    candles: list of {"open": float, "high": float, "low": float, "close": float, "date": str}
    """
    if len(candles) < 5:
        return []

    pivots = []

    # Find pivot highs and lows (3-candle pattern)
    for i in range(2, len(candles) - 2):
        high = candles[i]["high"]
        low = candles[i]["low"]

        # Pivot high: higher than 2 candles on each side
        if (high > candles[i-1]["high"] and high > candles[i-2]["high"]
                and high > candles[i+1]["high"] and high > candles[i+2]["high"]):
            pivots.append({"type": "resistance", "price": high, "date": candles[i]["date"]})

        # Pivot low: lower than 2 candles on each side
        if (low < candles[i-1]["low"] and low < candles[i-2]["low"]
                and low < candles[i+1]["low"] and low < candles[i+2]["low"]):
            pivots.append({"type": "support", "price": low, "date": candles[i]["date"]})

    # Cluster nearby pivots into zones
    zones = []
    used = set()

    for i, p in enumerate(pivots):
        if i in used:
            continue

        cluster = [p]
        used.add(i)

        for j, q in enumerate(pivots):
            if j in used or p["type"] != q["type"]:
                continue
            if abs(p["price"] - q["price"]) / p["price"] <= ZONE_TOLERANCE:
                cluster.append(q)
                used.add(j)

        if len(cluster) >= MIN_TOUCHES:
            prices = [c["price"] for c in cluster]
            zones.append({
                "ticker": ticker,
                "zone_type": p["type"],
                "price_low": min(prices),
                "price_high": max(prices),
                "strength": len(cluster),
                "last_tested": cluster[-1]["date"],
            })

    return zones


async def save_zones(ticker: str, zones: list[dict], db: AsyncSession):
    # Clear old zones for this ticker
    result = await db.execute(select(Zone).where(Zone.ticker == ticker))
    for old_zone in result.scalars().all():
        await db.delete(old_zone)

    for z in zones:
        zone = Zone(
            ticker=z["ticker"],
            zone_type=z["zone_type"],
            price_low=z["price_low"],
            price_high=z["price_high"],
            strength=z["strength"],
            last_tested_at=datetime.fromisoformat(z["last_tested"]) if isinstance(z["last_tested"], str) else z["last_tested"],
        )
        db.add(zone)
    await db.commit()


async def check_price_vs_zones(ticker: str, current_price: float, db: AsyncSession) -> ZoneCheck:
    result = await db.execute(select(Zone).where(Zone.ticker == ticker))
    zones = result.scalars().all()

    supports = [z for z in zones if z.zone_type == "support"]
    resistances = [z for z in zones if z.zone_type == "resistance"]

    nearest_support = None
    nearest_resistance = None

    # Find nearest support below current price
    below_supports = [z for z in supports if float(z.price_high) <= current_price]
    if below_supports:
        nearest = max(below_supports, key=lambda z: float(z.price_high))
        nearest_support = {
            "price_low": float(nearest.price_low),
            "price_high": float(nearest.price_high),
            "strength": nearest.strength,
        }

    # Find nearest resistance above current price
    above_resistances = [z for z in resistances if float(z.price_low) >= current_price]
    if above_resistances:
        nearest = min(above_resistances, key=lambda z: float(z.price_low))
        nearest_resistance = {
            "price_low": float(nearest.price_low),
            "price_high": float(nearest.price_high),
            "strength": nearest.strength,
        }

    # Check if currently in a zone
    in_zone = None
    for z in zones:
        if float(z.price_low) <= current_price <= float(z.price_high):
            in_zone = z.zone_type
            break

    dist_support = None
    dist_resistance = None
    if nearest_support:
        dist_support = round((current_price - nearest_support["price_high"]) / current_price, 4)
    if nearest_resistance:
        dist_resistance = round((nearest_resistance["price_low"] - current_price) / current_price, 4)

    return ZoneCheck(
        ticker=ticker,
        current_price=current_price,
        nearest_support=nearest_support,
        nearest_resistance=nearest_resistance,
        in_zone=in_zone,
        distance_to_support_pct=dist_support,
        distance_to_resistance_pct=dist_resistance,
    )
