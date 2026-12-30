import asyncio
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.worker import celery_app
from app.core.database import async_session
from app.core.security import decrypt_token
from app.models.broker_connection import BrokerConnection
from app.models.account import Account
from app.models.holding import Holding
from app.brokers.registry import get_broker_adapter


async def _sync_broker_connection(connection_id: str):
    async with async_session() as db:
        result = await db.execute(
            select(BrokerConnection).where(BrokerConnection.id == connection_id)
        )
        conn = result.scalar_one_or_none()
        if not conn or conn.status != "active":
            return

        adapter = get_broker_adapter(conn.broker, decrypt_token(conn.access_token))

        # Sync accounts
        broker_accounts = await adapter.get_accounts()
        for ba in broker_accounts:
            acct_result = await db.execute(
                select(Account).where(
                    Account.broker_account_id == ba.broker_account_id,
                    Account.user_id == conn.user_id,
                )
            )
            account = acct_result.scalar_one_or_none()
            if account:
                account.cash_balance = ba.cash_balance
                account.total_value = ba.total_value
                account.last_synced_at = datetime.utcnow()
            else:
                account = Account(
                    user_id=conn.user_id,
                    broker_connection_id=conn.id,
                    broker_account_id=ba.broker_account_id,
                    account_type=ba.account_type,
                    account_name=ba.account_name,
                    cash_balance=ba.cash_balance,
                    total_value=ba.total_value,
                    can_trade=ba.can_trade,
                    last_synced_at=datetime.utcnow(),
                )
                db.add(account)
                await db.flush()

            # Sync positions for this account
            positions = await adapter.get_positions(ba.broker_account_id)
            for pos in positions:
                hold_result = await db.execute(
                    select(Holding).where(
                        Holding.account_id == account.id,
                        Holding.ticker == pos.ticker,
                    )
                )
                holding = hold_result.scalar_one_or_none()
                if holding:
                    holding.quantity = pos.quantity
                    holding.avg_cost_basis = pos.avg_cost_basis
                    holding.current_price = pos.current_price
                    holding.market_value = pos.market_value
                    holding.unrealized_gain = pos.market_value - (pos.avg_cost_basis * pos.quantity)
                    cost = pos.avg_cost_basis * pos.quantity
                    holding.unrealized_gain_pct = (holding.unrealized_gain / cost) if cost else 0
                    holding.last_synced_at = datetime.utcnow()
                else:
                    cost = pos.avg_cost_basis * pos.quantity
                    gain = pos.market_value - cost
                    holding = Holding(
                        account_id=account.id,
                        user_id=conn.user_id,
                        ticker=pos.ticker,
                        quantity=pos.quantity,
                        avg_cost_basis=pos.avg_cost_basis,
                        current_price=pos.current_price,
                        market_value=pos.market_value,
                        unrealized_gain=gain,
                        unrealized_gain_pct=(gain / cost) if cost else 0,
                        last_synced_at=datetime.utcnow(),
                    )
                    db.add(holding)

        await db.commit()


@celery_app.task(name="sync_broker")
def sync_broker(connection_id: str):
    asyncio.run(_sync_broker_connection(connection_id))
