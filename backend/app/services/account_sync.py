"""Account sync: pull accounts and positions from broker adapters into the database."""

import logging
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.account import Account
from app.models.holding import Holding
from app.models.broker_connection import BrokerConnection
from app.brokers.registry import get_broker_adapter
from app.core.security import decrypt_token
from app.services.classification import classify_holding

logger = logging.getLogger(__name__)


async def sync_connection(connection: BrokerConnection, db: AsyncSession) -> dict:
    """Sync all accounts and positions for a single broker connection."""
    try:
        access_token = decrypt_token(connection.access_token)
    except Exception:
        logger.error("Failed to decrypt token for connection %s", connection.id)
        return {"connection_id": str(connection.id), "status": "error", "error": "token_decryption_failed"}

    try:
        adapter = get_broker_adapter(
            broker=connection.broker,
            access_token=access_token,
            user_id=connection.broker_user_id,
        )
    except ValueError as e:
        return {"connection_id": str(connection.id), "status": "error", "error": str(e)}

    synced_accounts = 0
    synced_holdings = 0

    try:
        broker_accounts = await adapter.get_accounts()
    except Exception as e:
        logger.error("Failed to fetch accounts from %s: %s", connection.broker, e)
        return {"connection_id": str(connection.id), "status": "error", "error": f"fetch_accounts_failed: {e}"}

    for ba in broker_accounts:
        # Upsert account
        result = await db.execute(
            select(Account).where(
                Account.user_id == connection.user_id,
                Account.broker_connection_id == connection.id,
                Account.broker_account_id == ba.broker_account_id,
            )
        )
        account = result.scalar_one_or_none()

        if account is None:
            account = Account(
                user_id=connection.user_id,
                broker_connection_id=connection.id,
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
        else:
            account.account_type = ba.account_type
            account.account_name = ba.account_name or account.account_name
            account.cash_balance = ba.cash_balance
            account.total_value = ba.total_value
            account.can_trade = ba.can_trade
            account.last_synced_at = datetime.utcnow()

        synced_accounts += 1

        # Sync positions for this account
        try:
            positions = await adapter.get_positions(ba.broker_account_id)
        except Exception as e:
            logger.warning("Failed to fetch positions for account %s: %s", ba.broker_account_id, e)
            continue

        # Track which tickers we see so we can remove stale holdings
        seen_tickers = set()

        for pos in positions:
            seen_tickers.add(pos.ticker)

            result = await db.execute(
                select(Holding).where(
                    Holding.account_id == account.id,
                    Holding.ticker == pos.ticker,
                )
            )
            holding = result.scalar_one_or_none()

            if holding is None:
                holding = Holding(
                    account_id=account.id,
                    user_id=connection.user_id,
                    ticker=pos.ticker,
                    quantity=pos.quantity,
                    avg_cost_basis=pos.avg_cost_basis,
                    current_price=pos.current_price,
                    market_value=pos.market_value,
                    unrealized_gain=pos.market_value - (pos.avg_cost_basis * pos.quantity),
                    unrealized_gain_pct=(
                        (pos.market_value - (pos.avg_cost_basis * pos.quantity))
                        / (pos.avg_cost_basis * pos.quantity)
                        if pos.avg_cost_basis * pos.quantity > 0
                        else 0
                    ),
                    last_synced_at=datetime.utcnow(),
                )
                db.add(holding)
                await db.flush()
                # Classify the new holding
                await classify_holding(holding, db)
            else:
                holding.quantity = pos.quantity
                holding.avg_cost_basis = pos.avg_cost_basis
                holding.current_price = pos.current_price
                holding.market_value = pos.market_value
                total_cost = pos.avg_cost_basis * pos.quantity
                holding.unrealized_gain = pos.market_value - total_cost
                holding.unrealized_gain_pct = (
                    (pos.market_value - total_cost) / total_cost if total_cost > 0 else 0
                )
                holding.last_synced_at = datetime.utcnow()

            synced_holdings += 1

        # Remove holdings no longer in broker (sold positions)
        result = await db.execute(
            select(Holding).where(
                Holding.account_id == account.id,
            )
        )
        existing_holdings = result.scalars().all()
        for h in existing_holdings:
            if h.ticker not in seen_tickers:
                await db.delete(h)

        # Update account total value from positions
        account.total_value = sum(pos.market_value for pos in positions) + ba.cash_balance

    await db.commit()

    return {
        "connection_id": str(connection.id),
        "broker": connection.broker,
        "status": "success",
        "accounts_synced": synced_accounts,
        "holdings_synced": synced_holdings,
    }


async def sync_all_accounts(user_id, db: AsyncSession) -> list[dict]:
    """Sync all active broker connections for a user."""
    result = await db.execute(
        select(BrokerConnection).where(
            BrokerConnection.user_id == user_id,
            BrokerConnection.status == "active",
        )
    )
    connections = result.scalars().all()

    if not connections:
        return [{"status": "no_active_connections"}]

    results = []
    for conn in connections:
        sync_result = await sync_connection(conn, db)
        results.append(sync_result)

    return results
