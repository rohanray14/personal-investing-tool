import uuid
from datetime import datetime

from pydantic import BaseModel


class HoldingResponse(BaseModel):
    id: uuid.UUID
    account_id: uuid.UUID
    ticker: str
    quantity: float
    avg_cost_basis: float
    current_price: float
    market_value: float
    unrealized_gain: float
    unrealized_gain_pct: float
    style: str | None
    market_cap: str | None
    sector: str | None
    last_synced_at: datetime | None

    model_config = {"from_attributes": True}


class PortfolioSummary(BaseModel):
    total_market_value: float
    total_unrealized_gain: float
    total_unrealized_gain_pct: float
    holdings_count: int
    style_breakdown: dict[str, float]
    cap_breakdown: dict[str, float]
    sector_breakdown: dict[str, float]
