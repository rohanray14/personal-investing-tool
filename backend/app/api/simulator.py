from dataclasses import asdict

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.services.simulator import simulate_trades, SimulatedTrade

router = APIRouter()


class TradeInput(BaseModel):
    ticker: str
    action: str
    quantity: float
    price: float


class SimulateRequest(BaseModel):
    trades: list[TradeInput]


@router.post("/simulate")
async def simulate(
    body: SimulateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    trades = [
        SimulatedTrade(ticker=t.ticker.upper(), action=t.action, quantity=t.quantity, price=t.price)
        for t in body.trades
    ]
    result = await simulate_trades(user.id, trades, db)
    return asdict(result)
