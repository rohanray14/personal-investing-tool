import uuid

from pydantic import BaseModel


class RiskProfileCreate(BaseModel):
    investment_horizon: str  # short, medium, long
    risk_tolerance: str  # conservative, moderate, aggressive
    income_stability: str  # stable, variable, retired
    loss_reaction: str  # sell, hold, buy_more
    experience_level: str  # beginner, intermediate, advanced


class RiskProfileResponse(BaseModel):
    id: uuid.UUID
    investment_horizon: str
    risk_tolerance: str
    income_stability: str
    loss_reaction: str
    experience_level: str
    computed_score: int | None

    model_config = {"from_attributes": True}


class TargetAllocationResponse(BaseModel):
    style_growth: float
    style_value: float
    style_hybrid: float
    cap_large: float
    cap_mid: float
    cap_small: float
    sectors: dict[str, float]
    is_custom: bool

    model_config = {"from_attributes": True}


class TargetAllocationUpdate(BaseModel):
    style_growth: float | None = None
    style_value: float | None = None
    style_hybrid: float | None = None
    cap_large: float | None = None
    cap_mid: float | None = None
    cap_small: float | None = None
    sectors: dict[str, float] | None = None
