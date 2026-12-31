"""SnapTrade broker adapter — unified access to 20+ brokerages."""

from datetime import datetime

from snaptrade_client import SnapTrade, CommercialApiKeyAuth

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
    auth = CommercialApiKeyAuth(
        "commercialApiKey",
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
        response = self._client.account_information.list_all_user_accounts(
            user_id=self._user_id,
            user_secret=self._user_secret,
        )

        results = response.body
        # New API wraps in {"results": [...]}
        if isinstance(results, dict):
            results = results.get("results", [])

        accounts = []
        for acct in results:
            # Get cash from balances endpoint
            cash = 0.0
            try:
                bal_resp = self._client.account_information.get_account_balances_v2(
                    user_id=self._user_id,
                    user_secret=self._user_secret,
                    account_id=acct["id"],
                )
                bal = bal_resp.body
                cash_list = bal.get("cash", [])
                for c in cash_list:
                    if c.get("currency") == "USD":
                        cash = float(c.get("amount", 0) or 0)
            except Exception:
                pass

            net_value = acct.get("net_value", {})
            total = float(net_value.get("amount", 0) or 0) if isinstance(net_value, dict) else 0

            # Derive account type from display_name
            display_name = acct.get("display_name", "")
            raw_type = acct.get("raw_type", "")
            account_type = _derive_account_type(display_name, raw_type)

            accounts.append(BrokerAccount(
                broker_account_id=acct["id"],
                account_type=account_type,
                account_name=display_name or acct.get("masked_account_number", "Account"),
                cash_balance=cash,
                total_value=total if total else cash,
                can_trade=True,
            ))
        return accounts

    async def get_positions(self, account_id: str) -> list[BrokerPosition]:
        response = self._client.account_information.get_all_account_positions(
            user_id=self._user_id,
            user_secret=self._user_secret,
            account_id=account_id,
        )

        body = response.body
        if isinstance(body, dict):
            items = body.get("results", [])
        else:
            items = body if isinstance(body, list) else []

        positions = []
        for pos in items:
            # Skip cash equivalents (money market funds etc)
            if pos.get("cash_equivalent"):
                continue

            instrument = pos.get("instrument", {})
            ticker = instrument.get("symbol", "") or instrument.get("raw_symbol", "")
            if not ticker:
                ticker = instrument.get("description", "UNKNOWN")

            units = float(pos.get("units", 0) or 0)
            price = float(pos.get("price", 0) or 0)
            avg_cost = float(pos.get("cost_basis", 0) or 0)
            market_value = units * price

            positions.append(BrokerPosition(
                ticker=ticker,
                quantity=units,
                avg_cost_basis=avg_cost,
                current_price=price,
                market_value=market_value,
            ))
        return positions

    async def get_quote(self, ticker: str) -> BrokerQuote:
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


def _derive_account_type(display_name: str, raw_type: str) -> str:
    """Derive a normalized account type from SnapTrade display name."""
    name_lower = display_name.lower()
    if "roth" in name_lower:
        return "roth_ira"
    if "traditional" in name_lower or "rollover" in name_lower:
        return "traditional_ira"
    if "401k" in name_lower or "401(k)" in name_lower:
        return "401k"
    if "529" in name_lower:
        return "529"
    if "hsa" in name_lower:
        return "hsa"
    return "taxable"
