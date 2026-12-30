from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.stock_metadata import StockMetadata
from app.models.holding import Holding

router = APIRouter()


@router.get("/")
async def search_stocks(
    q: str = Query(..., min_length=1),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query_upper = q.upper()
    query_lower = q.lower()

    # Search stock metadata
    result = await db.execute(
        select(StockMetadata).where(
            or_(
                StockMetadata.ticker.ilike(f"%{q}%"),
                StockMetadata.name.ilike(f"%{q}%"),
            )
        ).limit(20)
    )
    stocks = result.scalars().all()

    # Check which ones user holds
    held_result = await db.execute(
        select(Holding.ticker).where(Holding.user_id == user.id).distinct()
    )
    held_tickers = {row[0] for row in held_result.all()}

    return [
        {
            "ticker": s.ticker,
            "name": s.name,
            "sector": s.sector,
            "market_cap": s.market_cap_category,
            "style": s.style,
            "is_held": s.ticker in held_tickers,
        }
        for s in stocks
    ]
