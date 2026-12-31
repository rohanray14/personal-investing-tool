"""
Seed script: creates a demo user with realistic portfolio data.

Usage:
    cd backend
    source venv/bin/activate
    PYTHONPATH=. python seed.py
"""

import asyncio
import uuid
from datetime import datetime, date, timedelta

from sqlalchemy import select, text

from app.core.database import async_session, engine
from app.core.auth import hash_password
from app.models import (
    User, RiskProfile, TargetAllocation, BrokerConnection,
    Account, Holding, TaxLot, Transaction, WatchlistItem,
)
from app.models.stock_metadata import StockMetadata


DEMO_EMAIL = "demo@example.com"
DEMO_PASSWORD = "demo1234"


# ── Realistic portfolio data ──────────────────────────────────────────

ACCOUNTS = [
    {"type": "taxable",        "name": "Individual Brokerage", "cash": 12_450.00},
    {"type": "roth_ira",       "name": "Roth IRA",             "cash": 3_200.00},
    {"type": "traditional_ira","name": "Traditional IRA",      "cash": 1_800.00},
]

# ticker, qty, avg_cost, current_price, style, cap, sector, account_index
HOLDINGS = [
    # ── Taxable ──
    ("AAPL",   50,  142.50, 195.20, "growth",  "large", "technology",           0),
    ("MSFT",   30,  280.00, 420.50, "growth",  "large", "technology",           0),
    ("JPM",    40,  135.00, 198.75, "value",   "large", "financials",           0),
    ("JNJ",    25,  160.00, 155.30, "value",   "large", "health_care",          0),
    ("VTI",   100,  200.00, 265.80, "hybrid",  "large", "diversified",          0),
    ("AMZN",   20,  120.00, 185.40, "growth",  "large", "consumer_discretionary", 0),
    ("XOM",    35,   95.00, 108.60, "value",   "large", "energy",               0),
    ("COST",   15,  480.00, 580.25, "growth",  "large", "consumer_staples",     0),
    # ── Roth IRA ──
    ("VGT",    45,  350.00, 520.10, "growth",  "large", "technology",           1),
    ("SCHD",   80,   72.00,  78.50, "value",   "large", "diversified",          1),
    ("CRWD",   25,  150.00, 285.60, "growth",  "large", "technology",           1),
    ("PLTR",   60,   15.00,  22.40, "growth",  "mid",   "technology",           1),
    ("SQ",     30,   65.00,  72.80, "growth",  "mid",   "financials",           1),
    # ── Traditional IRA ──
    ("VTI",    60,  210.00, 265.80, "hybrid",  "large", "diversified",          2),
    ("AAPL",   20,  155.00, 195.20, "growth",  "large", "technology",           2),
    ("O",      50,   60.00,  56.80, "value",   "mid",   "real_estate",          2),
    ("INTC",   80,   35.00,  28.50, "value",   "large", "technology",           2),
]

# ticker, qty, cost_per_share, acquired_date_offset_days (from today), account_index
TAX_LOTS = [
    # AAPL in taxable - 2 lots
    ("AAPL", 30, 130.00, 800, 0),  # long-term
    ("AAPL", 20, 161.25, 200, 0),  # short-term, approaching LT
    # MSFT in taxable
    ("MSFT", 20, 260.00, 600, 0),
    ("MSFT", 10, 320.00, 150, 0),
    # JPM in taxable
    ("JPM",  40, 135.00, 450, 0),
    # JNJ in taxable - loss position
    ("JNJ",  25, 160.00, 500, 0),
    # VTI in taxable
    ("VTI",  60, 190.00, 900, 0),
    ("VTI",  40, 215.00, 300, 0),
    # AMZN
    ("AMZN", 20, 120.00, 400, 0),
    # XOM
    ("XOM",  35,  95.00, 350, 0),
    # COST
    ("COST", 15, 480.00, 250, 0),
    # VGT in Roth
    ("VGT",  45, 350.00, 700, 1),
    # SCHD in Roth
    ("SCHD", 80,  72.00, 500, 1),
    # CRWD
    ("CRWD", 25, 150.00, 180, 1),
    # PLTR
    ("PLTR", 60,  15.00, 400, 1),
    # SQ
    ("SQ",   30,  65.00, 320, 1),
    # VTI in Trad IRA
    ("VTI",  60, 210.00, 550, 2),
    # AAPL in Trad IRA
    ("AAPL", 20, 155.00, 350, 2),
    # O
    ("O",    50,  60.00, 450, 2),
    # INTC - loss position
    ("INTC", 80,  35.00, 280, 2),
]

# type, ticker, qty, price, days_ago, account_index
TRANSACTIONS = [
    ("buy",  "AAPL",  30, 130.00, 800, 0),
    ("buy",  "AAPL",  20, 161.25, 200, 0),
    ("buy",  "MSFT",  20, 260.00, 600, 0),
    ("buy",  "MSFT",  10, 320.00, 150, 0),
    ("buy",  "JPM",   40, 135.00, 450, 0),
    ("buy",  "JNJ",   25, 160.00, 500, 0),
    ("buy",  "VTI",  100, 200.00, 700, 0),
    ("buy",  "AMZN",  20, 120.00, 400, 0),
    ("buy",  "XOM",   35,  95.00, 350, 0),
    ("buy",  "COST",  15, 480.00, 250, 0),
    ("dividend", "AAPL",  0, 0, 90, 0),
    ("dividend", "JPM",   0, 0, 85, 0),
    ("dividend", "VTI",   0, 0, 80, 0),
    ("dividend", "XOM",   0, 0, 75, 0),
    ("buy",  "VGT",   45, 350.00, 700, 1),
    ("buy",  "SCHD",  80,  72.00, 500, 1),
    ("buy",  "CRWD",  25, 150.00, 180, 1),
    ("buy",  "PLTR",  60,  15.00, 400, 1),
    ("buy",  "SQ",    30,  65.00, 320, 1),
    ("buy",  "VTI",   60, 210.00, 550, 2),
    ("buy",  "AAPL",  20, 155.00, 350, 2),
    ("buy",  "O",     50,  60.00, 450, 2),
    ("buy",  "INTC",  80,  35.00, 280, 2),
    ("dividend", "SCHD", 0, 0, 60, 1),
    ("dividend", "O",    0, 0, 55, 2),
]

DIVIDEND_AMOUNTS = {
    "AAPL": 48.00, "JPM": 160.00, "VTI": 155.00, "XOM": 96.25,
    "SCHD": 184.00, "O": 62.50,
}


async def seed():
    async with async_session() as db:
        # Check if demo user already exists
        existing = await db.execute(select(User).where(User.email == DEMO_EMAIL))
        if existing.scalar_one_or_none():
            print(f"Demo user {DEMO_EMAIL} already exists. Dropping and re-seeding...")
            await db.execute(text("DELETE FROM tax_lots WHERE user_id = (SELECT id FROM users WHERE email = :e)"), {"e": DEMO_EMAIL})
            await db.execute(text("DELETE FROM transactions WHERE user_id = (SELECT id FROM users WHERE email = :e)"), {"e": DEMO_EMAIL})
            await db.execute(text("DELETE FROM holdings WHERE user_id = (SELECT id FROM users WHERE email = :e)"), {"e": DEMO_EMAIL})
            await db.execute(text("DELETE FROM watchlist_items WHERE user_id = (SELECT id FROM users WHERE email = :e)"), {"e": DEMO_EMAIL})
            await db.execute(text("DELETE FROM accounts WHERE user_id = (SELECT id FROM users WHERE email = :e)"), {"e": DEMO_EMAIL})
            await db.execute(text("DELETE FROM broker_connections WHERE user_id = (SELECT id FROM users WHERE email = :e)"), {"e": DEMO_EMAIL})
            await db.execute(text("DELETE FROM target_allocations WHERE user_id = (SELECT id FROM users WHERE email = :e)"), {"e": DEMO_EMAIL})
            await db.execute(text("DELETE FROM risk_profiles WHERE user_id = (SELECT id FROM users WHERE email = :e)"), {"e": DEMO_EMAIL})
            await db.execute(text("DELETE FROM users WHERE email = :e"), {"e": DEMO_EMAIL})
            await db.commit()

        # ── User ──
        user = User(
            id=uuid.uuid4(),
            email=DEMO_EMAIL,
            name="Demo Investor",
            hashed_password=hash_password(DEMO_PASSWORD),
        )
        db.add(user)
        await db.flush()
        print(f"Created user: {user.email} (password: {DEMO_PASSWORD})")

        # ── Risk Profile ──
        profile = RiskProfile(
            user_id=user.id,
            investment_horizon="long",
            risk_tolerance="moderate",
            income_stability="stable",
            loss_reaction="hold",
            experience_level="intermediate",
            computed_score=65,
        )
        db.add(profile)

        # ── Target Allocation ──
        allocation = TargetAllocation(
            user_id=user.id,
            style_growth=0.40,
            style_value=0.35,
            style_hybrid=0.25,
            cap_large=0.70,
            cap_mid=0.20,
            cap_small=0.10,
            sectors={
                "technology": 0.27,
                "financials": 0.16,
                "health_care": 0.13,
                "consumer_discretionary": 0.11,
                "energy": 0.09,
                "consumer_staples": 0.09,
                "diversified": 0.10,
                "real_estate": 0.05,
            },
        )
        db.add(allocation)

        # ── Broker Connection (fake/demo) ──
        broker = BrokerConnection(
            id=uuid.uuid4(),
            user_id=user.id,
            broker="demo",
            access_token="demo-token",
            refresh_token="demo-refresh",
            status="active",
            broker_user_id="demo-user",
        )
        db.add(broker)
        await db.flush()

        # ── Accounts ──
        account_objs = []
        for acct in ACCOUNTS:
            a = Account(
                id=uuid.uuid4(),
                user_id=user.id,
                broker_connection_id=broker.id,
                broker_account_id=f"DEMO-{acct['type'].upper()}-001",
                account_type=acct["type"],
                account_name=acct["name"],
                cash_balance=acct["cash"],
                total_value=acct["cash"],  # will update after holdings
                last_synced_at=datetime.utcnow(),
            )
            db.add(a)
            account_objs.append(a)
        await db.flush()

        # ── Holdings ──
        holding_objs = {}  # (ticker, account_idx) -> Holding
        for ticker, qty, avg_cost, price, style, cap, sector, acct_idx in HOLDINGS:
            mv = round(qty * price, 2)
            cost = round(qty * avg_cost, 2)
            gain = round(mv - cost, 2)
            gain_pct = round(gain / cost, 4) if cost else 0

            h = Holding(
                id=uuid.uuid4(),
                account_id=account_objs[acct_idx].id,
                user_id=user.id,
                ticker=ticker,
                quantity=qty,
                avg_cost_basis=avg_cost,
                current_price=price,
                market_value=mv,
                unrealized_gain=gain,
                unrealized_gain_pct=gain_pct,
                style=style,
                market_cap=cap,
                sector=sector,
                last_synced_at=datetime.utcnow(),
            )
            db.add(h)
            holding_objs[(ticker, acct_idx)] = h
        await db.flush()

        # Update account total_value
        for idx, acct_obj in enumerate(account_objs):
            holdings_value = sum(
                h.market_value for (t, ai), h in holding_objs.items() if ai == idx
            )
            acct_obj.total_value = round(float(acct_obj.cash_balance) + holdings_value, 2)
        await db.flush()

        # ── Tax Lots ──
        today = date.today()
        for ticker, qty, cost_per, days_ago, acct_idx in TAX_LOTS:
            acquired = today - timedelta(days=days_ago)
            is_lt = days_ago > 365
            days_to_lt = max(0, 366 - days_ago) if not is_lt else 0
            holding = holding_objs[(ticker, acct_idx)]
            current_price = float(holding.current_price)
            gain = round((current_price - cost_per) * qty, 2)
            gain_pct = round((current_price - cost_per) / cost_per, 4) if cost_per else 0

            lot = TaxLot(
                id=uuid.uuid4(),
                holding_id=holding.id,
                account_id=account_objs[acct_idx].id,
                user_id=user.id,
                ticker=ticker,
                quantity=qty,
                cost_basis_per_share=cost_per,
                total_cost_basis=round(cost_per * qty, 2),
                acquired_date=acquired,
                is_long_term=is_lt,
                days_until_long_term=days_to_lt if not is_lt else None,
                unrealized_gain=gain,
                unrealized_gain_pct=gain_pct,
            )
            db.add(lot)

        # ── Transactions ──
        for txn_type, ticker, qty, price, days_ago, acct_idx in TRANSACTIONS:
            executed = datetime.utcnow() - timedelta(days=days_ago)
            if txn_type == "dividend":
                amount = DIVIDEND_AMOUNTS.get(ticker, 50.00)
                t = Transaction(
                    account_id=account_objs[acct_idx].id,
                    user_id=user.id,
                    type="dividend",
                    ticker=ticker,
                    quantity=0,
                    price=0,
                    total_amount=amount,
                    description=f"Dividend payment - {ticker}",
                    executed_at=executed,
                )
            else:
                t = Transaction(
                    account_id=account_objs[acct_idx].id,
                    user_id=user.id,
                    type=txn_type,
                    ticker=ticker,
                    quantity=qty,
                    price=price,
                    total_amount=round(qty * price, 2),
                    description=f"{'Buy' if txn_type == 'buy' else 'Sell'} {qty} {ticker} @ ${price:.2f}",
                    executed_at=executed,
                )
            db.add(t)

        # ── Watchlist ──
        watchlist = [
            ("NVDA", 850.00, "AI leader, waiting for pullback"),
            ("GOOGL", 150.00, "Undervalued relative to peers"),
            ("V", 270.00, "Payments moat, waiting for entry"),
            ("LLY", 700.00, "Pharma growth, expensive but watching"),
        ]
        for ticker, target, notes in watchlist:
            w = WatchlistItem(
                user_id=user.id,
                ticker=ticker,
                target_buy_price=target,
                notes=notes,
            )
            db.add(w)

        # ── Stock Metadata (for search) ──
        # Clear existing metadata and re-seed
        await db.execute(text("DELETE FROM stock_metadata"))
        stock_meta = STOCK_METADATA
        for ticker, name, sector, industry, cap, style, div_yield, pe, beta in stock_meta:
            sm = StockMetadata(
                ticker=ticker,
                name=name,
                sector=sector,
                industry=industry,
                market_cap_category=cap,
                style=style,
                dividend_yield=div_yield,
                pe_ratio=pe,
                beta=beta,
            )
            db.add(sm)

        await db.commit()

        # Print summary
        total = sum(float(a.total_value) for a in account_objs)
        print(f"\nSeeded portfolio:")
        for a in account_objs:
            print(f"  {a.account_name}: {float(a.total_value):,.2f}")
        print(f"  Total portfolio: ${total:,.2f}")
        print(f"  Holdings: {len(holding_objs)}")
        print(f"  Tax lots: {len(TAX_LOTS)}")
        print(f"  Transactions: {len(TRANSACTIONS)}")
        print(f"  Watchlist: {len(watchlist)}")
        print(f"\nLogin: {DEMO_EMAIL} / {DEMO_PASSWORD}")


if __name__ == "__main__":
    asyncio.run(seed())
