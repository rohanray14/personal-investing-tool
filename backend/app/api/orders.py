import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.order import Order
from app.models.account import Account
from app.schemas.order import OrderCreate, OrderResponse

router = APIRouter()


@router.get("/", response_model=list[OrderResponse])
async def list_orders(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Order).where(Order.user_id == user.id).order_by(Order.created_at.desc()).limit(50)
    )
    return result.scalars().all()


@router.post("/", response_model=OrderResponse, status_code=201)
async def create_order(
    body: OrderCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Verify account belongs to user
    result = await db.execute(
        select(Account).where(Account.id == body.account_id, Account.user_id == user.id)
    )
    account = result.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")
    if not account.can_trade:
        raise HTTPException(status_code=400, detail="Trading not enabled for this account")

    order = Order(
        account_id=body.account_id,
        user_id=user.id,
        ticker=body.ticker.upper(),
        side=body.side,
        order_type=body.order_type,
        quantity=body.quantity,
        limit_price=body.limit_price,
        stop_price=body.stop_price,
    )
    db.add(order)
    await db.commit()
    await db.refresh(order)

    # TODO: submit to broker via abstraction layer
    return order


@router.delete("/{order_id}")
async def cancel_order(
    order_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Order).where(Order.id == order_id, Order.user_id == user.id)
    )
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status not in ("pending", "submitted"):
        raise HTTPException(status_code=400, detail="Order cannot be cancelled")

    order.status = "cancelled"
    await db.commit()
    return {"cancelled": True}
