import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.holding import Holding
from app.schemas.holding import HoldingResponse

router = APIRouter()


@router.get("/", response_model=list[HoldingResponse])
async def list_holdings(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    account_id: uuid.UUID | None = Query(None),
):
    query = select(Holding).where(Holding.user_id == user.id)
    if account_id:
        query = query.where(Holding.account_id == account_id)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{ticker}", response_model=list[HoldingResponse])
async def get_holdings_by_ticker(
    ticker: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Holding).where(Holding.user_id == user.id, Holding.ticker == ticker.upper())
    )
    return result.scalars().all()
