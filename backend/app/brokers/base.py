from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime


@dataclass
class BrokerAccount:
    broker_account_id: str
    account_type: str
    account_name: str | None
    cash_balance: float
    total_value: float
    can_trade: bool


@dataclass
class BrokerPosition:
    ticker: str
    quantity: float
    avg_cost_basis: float
    current_price: float
    market_value: float


@dataclass
class BrokerQuote:
    ticker: str
    price: float
    change: float
    change_pct: float
    volume: int
    timestamp: datetime


@dataclass
class BrokerOrderResult:
    broker_order_id: str
    status: str
    filled_quantity: float
    filled_price: float | None


class BrokerAdapter(ABC):
    """Base class for all broker integrations."""

    @abstractmethod
    async def get_accounts(self) -> list[BrokerAccount]:
        ...

    @abstractmethod
    async def get_positions(self, account_id: str) -> list[BrokerPosition]:
        ...

    @abstractmethod
    async def get_quote(self, ticker: str) -> BrokerQuote:
        ...

    @abstractmethod
    async def get_quotes(self, tickers: list[str]) -> list[BrokerQuote]:
        ...

    @abstractmethod
    async def place_order(
        self,
        account_id: str,
        ticker: str,
        side: str,
        quantity: float,
        order_type: str = "market",
        limit_price: float | None = None,
    ) -> BrokerOrderResult:
        ...

    @abstractmethod
    async def cancel_order(self, account_id: str, order_id: str) -> bool:
        ...

    @abstractmethod
    async def get_transactions(self, account_id: str, start_date: datetime, end_date: datetime) -> list[dict]:
        ...
