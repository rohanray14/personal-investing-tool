from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.risk_profile import RiskProfile
from app.models.target_allocation import TargetAllocation
from app.schemas.risk_profile import (
    RiskProfileCreate,
    RiskProfileResponse,
    TargetAllocationResponse,
    TargetAllocationUpdate,
)

router = APIRouter()

RISK_SCORE_MAP = {
    "conservative": 1, "moderate": 2, "aggressive": 3,
    "short": 1, "medium": 2, "long": 3,
    "stable": 3, "variable": 2, "retired": 1,
    "sell": 1, "hold": 2, "buy_more": 3,
    "beginner": 1, "intermediate": 2, "advanced": 3,
}

TARGET_PRESETS = {
    "conservative": {
        "style_growth": 0.20, "style_value": 0.60, "style_hybrid": 0.20,
        "cap_large": 0.70, "cap_mid": 0.20, "cap_small": 0.10,
    },
    "moderate": {
        "style_growth": 0.40, "style_value": 0.35, "style_hybrid": 0.25,
        "cap_large": 0.55, "cap_mid": 0.30, "cap_small": 0.15,
    },
    "aggressive": {
        "style_growth": 0.60, "style_value": 0.20, "style_hybrid": 0.20,
        "cap_large": 0.40, "cap_mid": 0.35, "cap_small": 0.25,
    },
}


def compute_risk_score(profile: RiskProfileCreate) -> int:
    score = sum([
        RISK_SCORE_MAP.get(profile.risk_tolerance, 2),
        RISK_SCORE_MAP.get(profile.investment_horizon, 2),
        RISK_SCORE_MAP.get(profile.income_stability, 2),
        RISK_SCORE_MAP.get(profile.loss_reaction, 2),
        RISK_SCORE_MAP.get(profile.experience_level, 2),
    ])
    return score


def score_to_category(score: int) -> str:
    if score <= 7:
        return "conservative"
    elif score <= 11:
        return "moderate"
    return "aggressive"


@router.post("/", response_model=RiskProfileResponse)
async def create_risk_profile(
    body: RiskProfileCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    score = compute_risk_score(body)
    category = score_to_category(score)

    result = await db.execute(select(RiskProfile).where(RiskProfile.user_id == user.id))
    existing = result.scalar_one_or_none()

    if existing:
        for field, value in body.model_dump().items():
            setattr(existing, field, value)
        existing.computed_score = score
        profile = existing
    else:
        profile = RiskProfile(user_id=user.id, computed_score=score, **body.model_dump())
        db.add(profile)

    # Auto-generate target allocation
    preset = TARGET_PRESETS[category]
    alloc_result = await db.execute(select(TargetAllocation).where(TargetAllocation.user_id == user.id))
    existing_alloc = alloc_result.scalar_one_or_none()

    if existing_alloc and not existing_alloc.is_custom:
        for field, value in preset.items():
            setattr(existing_alloc, field, value)
    elif not existing_alloc:
        alloc = TargetAllocation(user_id=user.id, **preset)
        db.add(alloc)

    await db.commit()
    await db.refresh(profile)
    return profile


@router.get("/", response_model=RiskProfileResponse)
async def get_risk_profile(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(RiskProfile).where(RiskProfile.user_id == user.id))
    profile = result.scalar_one_or_none()
    if not profile:
        raise HTTPException(status_code=404, detail="Risk profile not set")
    return profile


@router.get("/target-allocation", response_model=TargetAllocationResponse)
async def get_target_allocation(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(TargetAllocation).where(TargetAllocation.user_id == user.id))
    alloc = result.scalar_one_or_none()
    if not alloc:
        raise HTTPException(status_code=404, detail="Target allocation not set")
    return alloc


@router.put("/target-allocation", response_model=TargetAllocationResponse)
async def update_target_allocation(
    body: TargetAllocationUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(TargetAllocation).where(TargetAllocation.user_id == user.id))
    alloc = result.scalar_one_or_none()
    if not alloc:
        raise HTTPException(status_code=404, detail="Target allocation not set")

    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(alloc, field, value)
    alloc.is_custom = True

    await db.commit()
    await db.refresh(alloc)
    return alloc
