import uuid
from datetime import datetime

from pydantic import BaseModel


class OrderCreate(BaseModel):
    account_id: uuid.UUID
    ticker: str
    side: str  # buy, sell
    order_type: str = "market"
    quantity: float
    limit_price: float | None = None
    stop_price: float | None = None


class OrderResponse(BaseModel):
    id: uuid.UUID
    account_id: uuid.UUID
    ticker: str
    side: str
    order_type: str
    quantity: float
    limit_price: float | None
    stop_price: float | None
    filled_quantity: float
    filled_price: float | None
    status: str
    automation_level: str
    submitted_at: datetime | None
    filled_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}
