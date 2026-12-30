import uuid
from datetime import datetime

from pydantic import BaseModel


class AlertCreate(BaseModel):
    ticker: str
    alert_type: str
    condition: dict


class AlertResponse(BaseModel):
    id: uuid.UUID
    ticker: str
    alert_type: str
    condition: dict
    is_active: bool
    is_triggered: bool
    triggered_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}
