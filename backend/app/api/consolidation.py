from dataclasses import asdict

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.services.consolidation import (
    get_consolidated_positions,
    detect_overlaps,
    analyze_fees,
)

router = APIRouter()


@router.get("/positions")
async def consolidated_positions(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    positions = await get_consolidated_positions(user.id, db)
    return [asdict(p) for p in positions]


@router.get("/overlaps")
async def overlaps(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    items = await detect_overlaps(user.id, db)
    return [asdict(o) for o in items]


@router.get("/fees")
async def fees(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    analysis = await analyze_fees(user.id, db)
    return asdict(analysis)
