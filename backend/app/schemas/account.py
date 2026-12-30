import uuid
from datetime import datetime

from pydantic import BaseModel


class AccountResponse(BaseModel):
    id: uuid.UUID
    broker_account_id: str
    account_type: str
    account_name: str | None
    cash_balance: float
    total_value: float
    can_trade: bool
    last_synced_at: datetime | None

    model_config = {"from_attributes": True}


class AccountSummary(BaseModel):
    total_accounts: int
    total_value: float
    total_cash: float
    accounts: list[AccountResponse]
