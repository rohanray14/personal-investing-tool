import uuid
from datetime import datetime

from pydantic import BaseModel


class WatchlistItemCreate(BaseModel):
    ticker: str
    target_buy_price: float | None = None
    notes: str | None = None
    tags: list[str] = []


class WatchlistItemResponse(BaseModel):
    id: uuid.UUID
    ticker: str
    target_buy_price: float | None
    notes: str | None
    tags: list | dict
    created_at: datetime

    model_config = {"from_attributes": True}
