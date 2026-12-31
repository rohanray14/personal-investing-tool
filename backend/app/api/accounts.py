from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.account import Account
from app.schemas.account import AccountResponse, AccountSummary
from app.services.account_sync import sync_all_accounts

router = APIRouter()


@router.get("/", response_model=AccountSummary)
async def list_accounts(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Account).where(Account.user_id == user.id)
    )
    accounts = result.scalars().all()
    total_value = sum(float(a.total_value) for a in accounts)
    total_cash = sum(float(a.cash_balance) for a in accounts)
    return AccountSummary(
        total_accounts=len(accounts),
        total_value=total_value,
        total_cash=total_cash,
        accounts=accounts,
    )


@router.post("/sync")
async def sync_accounts(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    results = await sync_all_accounts(user.id, db)
    return {"status": "completed", "results": results}
