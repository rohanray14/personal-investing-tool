from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.services.news import fetch_news_for_ticker, fetch_market_news

router = APIRouter()


@router.get("/")
async def get_news(
    ticker: str = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if ticker:
        return await fetch_news_for_ticker(ticker.upper(), db)
    return await fetch_market_news(db)
