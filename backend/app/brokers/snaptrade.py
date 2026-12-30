"""SnapTrade broker adapter — unified access to 20+ brokerages."""

from datetime import datetime

from snaptrade_client import SnapTrade, AuthMode

from app.brokers.base import (
    BrokerAdapter,
    BrokerAccount,
    BrokerPosition,
    BrokerQuote,
    BrokerOrderResult,
)
from app.core.config import settings


def get_snaptrade_client() -> SnapTrade:
    """Get a configured SnapTrade client."""
    auth = AuthMode(
        "personalApiKey",
        consumer_key=settings.snaptrade_consumer_key,
        client_id=settings.snaptrade_client_id,
    )
    return SnapTrade(auth=auth)


class SnapTradeAdapter(BrokerAdapter):
    """Adapter for brokerages connected via SnapTrade."""

    def __init__(self, user_id: str, user_secret: str):
        self._user_id = user_id
        self._user_secret = user_secret
        self._client = get_snaptrade_client()

    async def get_accounts(self) -> list[BrokerAccount]:
        response = self._client.account_information.list_user_accounts(
            user_id=self._user_id,
            user_secret=self._user_secret,
        )

        accounts = []
        for acct in response.body:
            # Get balances for each account
            balances = {}
            try:
                bal_resp = self._client.account_information.get_user_account_balance(
                    user_id=self._user_id,
                    user_secret=self._user_secret,
                    account_id=acct["id"],
                )
                for bal in bal_resp.body:
                    if bal.get("currency", {}).get("code") == "USD":
                        balances[bal.get("type", "")] = bal.get("amount", 0)
            except Exception:
                pass

            cash = balances.get("CASH", 0) or 0
            total = sum(balances.values()) if balances else 0

            accounts.append(BrokerAccount(
                broker_account_id=acct["id"],
                account_type=acct.get("type", "unknown").lower(),
                account_name=acct.get("name"),
                cash_balance=float(cash),
                total_value=float(total) if total else float(cash),
                can_trade=acct.get("trading_enabled", False),
            ))
        return accounts

    async def get_positions(self, account_id: str) -> list[BrokerPosition]:
        response = self._client.account_information.get_user_account_positions(
            user_id=self._user_id,
            user_secret=self._user_secret,
            account_id=account_id,
        )

        positions = []
        for pos in response.body:
            symbol_info = pos.get("symbol", {})
            ticker = symbol_info.get("symbol", {}).get("symbol", "")
            if not ticker:
                ticker = symbol_info.get("description", "UNKNOWN")

            units = float(pos.get("units", 0) or 0)
            price = float(pos.get("price", 0) or 0)
            avg_cost = float(pos.get("average_purchase_price", 0) or 0)
            market_value = units * price if units and price else 0

            positions.append(BrokerPosition(
                ticker=ticker,
                quantity=units,
                avg_cost_basis=avg_cost,
                current_price=price,
                market_value=market_value,
            ))
        return positions

    async def get_quote(self, ticker: str) -> BrokerQuote:
        # SnapTrade doesn't have a direct quote endpoint,
        # use the market data symbols endpoint
        try:
            response = self._client.reference_data.get_symbol_by_ticker(
                ticker=ticker,
            )
            data = response.body
            return BrokerQuote(
                ticker=ticker,
                price=float(data.get("last_price", 0) or 0),
                change=0,
                change_pct=0,
                volume=0,
                timestamp=datetime.now(),
            )
        except Exception:
            return BrokerQuote(
                ticker=ticker,
                price=0,
                change=0,
                change_pct=0,
                volume=0,
                timestamp=datetime.now(),
            )

    async def get_quotes(self, tickers: list[str]) -> list[BrokerQuote]:
        return [await self.get_quote(t) for t in tickers]

    async def place_order(
        self,
        account_id: str,
        ticker: str,
        side: str,
        quantity: float,
        order_type: str = "market",
        limit_price: float | None = None,
    ) -> BrokerOrderResult:
        # Look up the universal symbol ID
        search_resp = self._client.reference_data.symbol_search(
            substring=ticker,
        )
        if not search_resp.body:
            raise ValueError(f"Symbol not found: {ticker}")

        universal_symbol_id = search_resp.body[0]["id"]

        order_params = {
            "user_id": self._user_id,
            "user_secret": self._user_secret,
            "account_id": account_id,
            "action": "BUY" if side == "buy" else "SELL",
            "universal_symbol_id": universal_symbol_id,
            "order_type": order_type.capitalize(),
            "time_in_force": "Day",
            "units": quantity,
        }

        if limit_price and order_type == "limit":
            order_params["price"] = limit_price

        response = self._client.trading.place_force_order(**order_params)
        data = response.body

        return BrokerOrderResult(
            broker_order_id=str(data.get("brokerage_order_id", "")),
            status=data.get("status", "submitted"),
            filled_quantity=float(data.get("filled_quantity", 0) or 0),
            filled_price=float(data["execution_price"]) if data.get("execution_price") else None,
        )

    async def cancel_order(self, account_id: str, order_id: str) -> bool:
        try:
            self._client.trading.cancel_user_account_order(
                user_id=self._user_id,
                user_secret=self._user_secret,
                account_id=account_id,
                brokerage_order_id=order_id,
            )
            return True
        except Exception:
            return False

    async def get_transactions(self, account_id: str, start_date: datetime, end_date: datetime) -> list[dict]:
        response = self._client.transactions_and_reporting.get_activities(
            user_id=self._user_id,
            user_secret=self._user_secret,
            start_date=start_date.strftime("%Y-%m-%d"),
            end_date=end_date.strftime("%Y-%m-%d"),
        )
        return [dict(t) for t in response.body]
