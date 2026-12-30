from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.zone import Zone
from app.services.zones import check_price_vs_zones

router = APIRouter()


@router.get("/")
async def list_zones(
    ticker: str = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(Zone)
    if ticker:
        query = query.where(Zone.ticker == ticker.upper())
    result = await db.execute(query.order_by(Zone.ticker, Zone.price_low))
    zones = result.scalars().all()
    return [
        {
            "id": str(z.id),
            "ticker": z.ticker,
            "zone_type": z.zone_type,
            "price_low": float(z.price_low),
            "price_high": float(z.price_high),
            "strength": z.strength,
            "last_tested_at": z.last_tested_at.isoformat() if z.last_tested_at else None,
        }
        for z in zones
    ]


@router.get("/check/{ticker}")
async def check_zones(
    ticker: str,
    price: float = Query(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await check_price_vs_zones(ticker.upper(), price, db)
    return {
        "ticker": result.ticker,
        "current_price": result.current_price,
        "nearest_support": result.nearest_support,
        "nearest_resistance": result.nearest_resistance,
        "in_zone": result.in_zone,
        "distance_to_support_pct": result.distance_to_support_pct,
        "distance_to_resistance_pct": result.distance_to_resistance_pct,
    }
