import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.automation_setting import AutomationSetting

router = APIRouter()


class AutomationSettingCreate(BaseModel):
    ticker: str
    holding_id: str | None = None
    automation_level: str = "notify"  # notify, suggest, auto
    sell_pct_at_resistance: float = 0.5


class AutomationSettingResponse(BaseModel):
    id: str
    ticker: str
    automation_level: str
    sell_pct_at_resistance: float


@router.get("/", response_model=list[AutomationSettingResponse])
async def list_automation_settings(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AutomationSetting).where(AutomationSetting.user_id == user.id)
    )
    settings = result.scalars().all()
    return [
        AutomationSettingResponse(
            id=str(s.id),
            ticker=s.ticker,
            automation_level=s.automation_level,
            sell_pct_at_resistance=float(s.sell_pct_at_resistance),
        )
        for s in settings
    ]


@router.post("/", response_model=AutomationSettingResponse, status_code=201)
async def create_automation_setting(
    body: AutomationSettingCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Upsert by ticker
    result = await db.execute(
        select(AutomationSetting).where(
            AutomationSetting.user_id == user.id,
            AutomationSetting.ticker == body.ticker.upper(),
        )
    )
    existing = result.scalar_one_or_none()

    if existing:
        existing.automation_level = body.automation_level
        existing.sell_pct_at_resistance = body.sell_pct_at_resistance
        setting = existing
    else:
        setting = AutomationSetting(
            user_id=user.id,
            ticker=body.ticker.upper(),
            holding_id=uuid.UUID(body.holding_id) if body.holding_id else None,
            automation_level=body.automation_level,
            sell_pct_at_resistance=body.sell_pct_at_resistance,
        )
        db.add(setting)

    await db.commit()
    await db.refresh(setting)
    return AutomationSettingResponse(
        id=str(setting.id),
        ticker=setting.ticker,
        automation_level=setting.automation_level,
        sell_pct_at_resistance=float(setting.sell_pct_at_resistance),
    )


@router.delete("/{setting_id}")
async def delete_automation_setting(
    setting_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AutomationSetting).where(
            AutomationSetting.id == setting_id,
            AutomationSetting.user_id == user.id,
        )
    )
    setting = result.scalar_one_or_none()
    if not setting:
        raise HTTPException(status_code=404, detail="Setting not found")
    await db.delete(setting)
    await db.commit()
    return {"deleted": True}
