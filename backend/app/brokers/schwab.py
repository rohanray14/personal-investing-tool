from datetime import datetime

import httpx

from app.brokers.base import (
    BrokerAdapter,
    BrokerAccount,
    BrokerPosition,
    BrokerQuote,
    BrokerOrderResult,
)

SCHWAB_API_BASE = "https://api.schwabapi.com"
SCHWAB_TRADER_BASE = f"{SCHWAB_API_BASE}/trader/v1"
SCHWAB_MARKET_BASE = f"{SCHWAB_API_BASE}/marketdata/v1"


class SchwabAdapter(BrokerAdapter):
    def __init__(self, access_token: str):
        self._token = access_token
        self._client = httpx.AsyncClient(
            base_url=SCHWAB_API_BASE,
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=30.0,
        )

    async def get_accounts(self) -> list[BrokerAccount]:
        resp = await self._client.get(f"{SCHWAB_TRADER_BASE}/accounts")
        resp.raise_for_status()
        accounts = []
        for item in resp.json():
            acct = item.get("securitiesAccount", {})
            accounts.append(BrokerAccount(
                broker_account_id=acct.get("accountNumber", ""),
                account_type=acct.get("type", "unknown").lower(),
                account_name=None,
                cash_balance=acct.get("currentBalances", {}).get("cashBalance", 0),
                total_value=acct.get("currentBalances", {}).get("liquidationValue", 0),
                can_trade=True,
            ))
        return accounts

    async def get_positions(self, account_id: str) -> list[BrokerPosition]:
        resp = await self._client.get(f"{SCHWAB_TRADER_BASE}/accounts/{account_id}")
        resp.raise_for_status()
        data = resp.json().get("securitiesAccount", {})
        positions = []
        for pos in data.get("positions", []):
            inst = pos.get("instrument", {})
            positions.append(BrokerPosition(
                ticker=inst.get("symbol", ""),
                quantity=pos.get("longQuantity", 0),
                avg_cost_basis=pos.get("averagePrice", 0),
                current_price=pos.get("marketValue", 0) / max(pos.get("longQuantity", 1), 1),
                market_value=pos.get("marketValue", 0),
            ))
        return positions

    async def get_quote(self, ticker: str) -> BrokerQuote:
        resp = await self._client.get(f"{SCHWAB_MARKET_BASE}/quotes/{ticker}")
        resp.raise_for_status()
        data = resp.json().get(ticker, {}).get("quote", {})
        return BrokerQuote(
            ticker=ticker,
            price=data.get("lastPrice", 0),
            change=data.get("netChange", 0),
            change_pct=data.get("netPercentChangeInDouble", 0),
            volume=data.get("totalVolume", 0),
            timestamp=datetime.now(),
        )

    async def get_quotes(self, tickers: list[str]) -> list[BrokerQuote]:
        symbols = ",".join(tickers)
        resp = await self._client.get(f"{SCHWAB_MARKET_BASE}/quotes", params={"symbols": symbols})
        resp.raise_for_status()
        quotes = []
        for ticker, item in resp.json().items():
            data = item.get("quote", {})
            quotes.append(BrokerQuote(
                ticker=ticker,
                price=data.get("lastPrice", 0),
                change=data.get("netChange", 0),
                change_pct=data.get("netPercentChangeInDouble", 0),
                volume=data.get("totalVolume", 0),
                timestamp=datetime.now(),
            ))
        return quotes

    async def place_order(
        self,
        account_id: str,
        ticker: str,
        side: str,
        quantity: float,
        order_type: str = "market",
        limit_price: float | None = None,
    ) -> BrokerOrderResult:
        instruction = "BUY" if side == "buy" else "SELL"
        order_body = {
            "orderType": order_type.upper(),
            "session": "NORMAL",
            "duration": "DAY",
            "orderStrategyType": "SINGLE",
            "orderLegCollection": [
                {
                    "instruction": instruction,
                    "quantity": quantity,
                    "instrument": {"symbol": ticker, "assetType": "EQUITY"},
                }
            ],
        }
        if limit_price and order_type == "limit":
            order_body["price"] = str(limit_price)

        resp = await self._client.post(
            f"{SCHWAB_TRADER_BASE}/accounts/{account_id}/orders",
            json=order_body,
        )
        resp.raise_for_status()
        # Schwab returns order ID in Location header
        location = resp.headers.get("Location", "")
        order_id = location.rsplit("/", 1)[-1] if location else ""
        return BrokerOrderResult(
            broker_order_id=order_id,
            status="submitted",
            filled_quantity=0,
            filled_price=None,
        )

    async def cancel_order(self, account_id: str, order_id: str) -> bool:
        resp = await self._client.delete(
            f"{SCHWAB_TRADER_BASE}/accounts/{account_id}/orders/{order_id}"
        )
        return resp.status_code == 200

    async def get_transactions(self, account_id: str, start_date: datetime, end_date: datetime) -> list[dict]:
        resp = await self._client.get(
            f"{SCHWAB_TRADER_BASE}/accounts/{account_id}/transactions",
            params={
                "startDate": start_date.strftime("%Y-%m-%dT00:00:00.000Z"),
                "endDate": end_date.strftime("%Y-%m-%dT00:00:00.000Z"),
            },
        )
        resp.raise_for_status()
        return resp.json()
