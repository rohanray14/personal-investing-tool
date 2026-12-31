"""Rebalance engine: tax-aware, account-aware buy/sell suggestions.

Strategy:
1. Cash-first: Use available cash to buy underweight categories before selling
2. Account-aware: Prefer tax-advantaged accounts (Roth, Traditional IRA) for sells
3. Tax-aware: Within taxable accounts, prefer selling loss lots (TLH) or long-term lots
4. Wash sale aware: Flag when a buy would trigger a wash sale
"""

from dataclasses import dataclass, field
from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.holding import Holding
from app.models.account import Account
from app.models.tax_lot import TaxLot
from app.models.target_allocation import TargetAllocation
from app.models.wash_sale_window import WashSaleWindow
from app.services.drift import calculate_drift, DRIFT_THRESHOLD

LONG_TERM_DAYS = 365
SHORT_TERM_RATE = 0.32
LONG_TERM_RATE = 0.15
MIN_TRADE = 10  # minimum dollar trade to suggest

# Account types ordered by tax preference for selling
# Roth: no tax on sells, Traditional: tax-deferred, Taxable: taxed now
TAX_ADVANTAGED_TYPES = {"roth_ira", "traditional_ira", "401k", "403b", "hsa", "529"}


@dataclass
class RebalanceSuggestion:
    ticker: str
    action: str  # "buy" or "sell"
    reason: str
    current_value: float
    suggested_change: float  # dollar amount (negative for sell)
    dimension: str
    category: str
    # New tax-aware fields
    account_name: str = ""
    account_type: str = ""
    account_id: str = ""
    is_tax_advantaged: bool = False
    estimated_tax: float = 0.0
    tax_strategy: str = ""  # "loss_harvest", "long_term_preferred", "tax_free", ""
    lots_to_sell: list[dict] = field(default_factory=list)
    wash_sale_warning: str = ""


async def generate_rebalance_suggestions(user_id, db: AsyncSession) -> list[RebalanceSuggestion]:
    """Generate tax-aware, account-aware rebalance suggestions."""
    drift_report = await calculate_drift(user_id, db)
    if not drift_report.needs_rebalance:
        return []

    total_mv = drift_report.total_market_value
    if total_mv == 0:
        return []

    # Load holdings with account info
    result = await db.execute(
        select(Holding)
        .where(Holding.user_id == user_id)
        .options(selectinload(Holding.account))
    )
    holdings = result.scalars().all()

    # Load accounts for cash balances
    acct_result = await db.execute(select(Account).where(Account.user_id == user_id))
    accounts = {str(a.id): a for a in acct_result.scalars().all()}

    # Load tax lots grouped by holding
    lot_result = await db.execute(
        select(TaxLot).where(TaxLot.user_id == user_id)
    )
    all_lots = lot_result.scalars().all()
    lots_by_holding: dict[str, list[TaxLot]] = defaultdict(list)
    for lot in all_lots:
        lots_by_holding[str(lot.holding_id)].append(lot)

    # Load active wash sale windows
    today = date.today()
    ws_result = await db.execute(
        select(WashSaleWindow).where(
            WashSaleWindow.user_id == user_id,
            WashSaleWindow.is_active == True,
            WashSaleWindow.window_end >= today,
        )
    )
    wash_windows = {w.ticker: w for w in ws_result.scalars().all()}

    # Group holdings by category, keeping account info
    def group_holdings(holdings):
        by_style = defaultdict(list)
        by_cap = defaultdict(list)
        by_sector = defaultdict(list)
        for h in holdings:
            if h.style:
                by_style[h.style].append(h)
            if h.market_cap:
                by_cap[h.market_cap].append(h)
            if h.sector:
                by_sector[h.sector].append(h)
        return by_style, by_cap, by_sector

    by_style, by_cap, by_sector = group_holdings(holdings)

    suggestions: list[RebalanceSuggestion] = []

    # Available cash by account (for cash-first buying)
    cash_by_account = {
        str(a.id): float(a.cash_balance)
        for a in accounts.values()
        if float(a.cash_balance) > MIN_TRADE
    }
    total_cash = sum(cash_by_account.values())

    for item in drift_report.items:
        if abs(item.drift_pct) < DRIFT_THRESHOLD:
            continue

        dollar_drift = abs(item.drift_pct) * total_mv

        if item.dimension == "style":
            group = by_style.get(item.category, [])
        elif item.dimension == "cap":
            group = by_cap.get(item.category, [])
        else:
            group = by_sector.get(item.category, [])

        if item.is_over and group:
            # SELL: Over-allocated
            sell_suggestions = _generate_sell_suggestions(
                group, dollar_drift, item, accounts, lots_by_holding, wash_windows, today
            )
            suggestions.extend(sell_suggestions)

        elif not item.is_over:
            # BUY: Under-allocated — use cash first
            buy_suggestions = _generate_buy_suggestions(
                group, dollar_drift, item, accounts, cash_by_account, wash_windows
            )
            suggestions.extend(buy_suggestions)

    # Deduplicate by ticker+account+action
    combined = _deduplicate_suggestions(suggestions)
    return combined


def _generate_sell_suggestions(
    group: list[Holding],
    dollar_amount: float,
    drift_item,
    accounts: dict[str, Account],
    lots_by_holding: dict[str, list[TaxLot]],
    wash_windows: dict,
    today: date,
) -> list[RebalanceSuggestion]:
    """Generate sell suggestions, preferring tax-advantaged accounts and tax-efficient lots."""
    suggestions = []

    # Sort holdings: tax-advantaged accounts first, then taxable
    def sell_priority(h: Holding) -> tuple:
        acct = accounts.get(str(h.account_id))
        acct_type = acct.account_type if acct else ""
        is_tax_adv = acct_type in TAX_ADVANTAGED_TYPES

        # Priority: 1) Roth (completely tax-free), 2) Traditional IRA, 3) Taxable with losses, 4) Taxable with LT gains
        if acct_type == "roth_ira":
            return (0, 0)
        elif is_tax_adv:
            return (1, 0)
        else:
            # Taxable: prefer holdings with losses (harvesting) then LT gains
            lots = lots_by_holding.get(str(h.id), [])
            has_loss_lots = any(float(l.unrealized_gain) < 0 for l in lots)
            if has_loss_lots:
                return (2, 0)  # loss harvest opportunity
            else:
                return (3, -_pct_long_term(lots, today))  # more LT = better

        return (4, 0)

    sorted_holdings = sorted(group, key=sell_priority)

    remaining = dollar_amount
    for h in sorted_holdings:
        if remaining <= MIN_TRADE:
            break

        mv = float(h.market_value)
        sell_amount = min(remaining, mv * 0.95)  # don't suggest liquidating entire position
        if sell_amount < MIN_TRADE:
            continue

        acct = accounts.get(str(h.account_id))
        acct_type = acct.account_type if acct else "unknown"
        acct_name = acct.account_name if acct else "Unknown"
        is_tax_adv = acct_type in TAX_ADVANTAGED_TYPES

        # Determine tax strategy and pick lots
        lots = lots_by_holding.get(str(h.id), [])
        tax_strategy, selected_lots, estimated_tax = _select_lots_for_sell(
            lots, sell_amount, float(h.current_price), is_tax_adv, today
        )

        # Check wash sale risk if selling at a loss in taxable
        wash_warning = ""
        if not is_tax_adv and estimated_tax < 0:
            ws = wash_windows.get(h.ticker)
            if ws:
                wash_warning = f"Wash sale window active until {ws.window_end.isoformat()}"

        reason = f"{drift_item.category} {drift_item.dimension} is {abs(drift_item.drift_pct)*100:.1f}% over target"
        if is_tax_adv:
            reason += f" (tax-free in {acct_type.replace('_', ' ').upper()})"
        elif tax_strategy == "loss_harvest":
            reason += " (harvesting losses)"
        elif tax_strategy == "long_term_preferred":
            reason += " (long-term gains, lower tax rate)"

        suggestions.append(RebalanceSuggestion(
            ticker=h.ticker,
            action="sell",
            reason=reason,
            current_value=mv,
            suggested_change=round(-sell_amount, 2),
            dimension=drift_item.dimension,
            category=drift_item.category,
            account_name=acct_name,
            account_type=acct_type,
            account_id=str(h.account_id),
            is_tax_advantaged=is_tax_adv,
            estimated_tax=round(estimated_tax, 2),
            tax_strategy=tax_strategy,
            lots_to_sell=selected_lots,
            wash_sale_warning=wash_warning,
        ))

        remaining -= sell_amount

    return suggestions


def _generate_buy_suggestions(
    group: list[Holding],
    dollar_amount: float,
    drift_item,
    accounts: dict[str, Account],
    cash_by_account: dict[str, float],
    wash_windows: dict,
) -> list[RebalanceSuggestion]:
    """Generate buy suggestions, using available cash first."""
    suggestions = []

    if not group:
        return suggestions

    # Determine how much cash is available
    total_available_cash = sum(cash_by_account.values())
    buy_from_cash = min(dollar_amount, total_available_cash)

    if buy_from_cash < MIN_TRADE:
        # Not enough cash — still suggest the buy but note it requires selling elsewhere
        group_mv = sum(float(h.market_value) for h in group)
        for h in group:
            share = float(h.market_value) / group_mv if group_mv else 1 / len(group)
            buy_amount = dollar_amount * share
            if buy_amount < MIN_TRADE:
                continue

            acct = accounts.get(str(h.account_id))
            acct_name = acct.account_name if acct else "Unknown"
            acct_type = acct.account_type if acct else "unknown"

            wash_warning = ""
            ws = wash_windows.get(h.ticker)
            if ws:
                wash_warning = f"Buying may trigger wash sale (window ends {ws.window_end.isoformat()})"

            suggestions.append(RebalanceSuggestion(
                ticker=h.ticker,
                action="buy",
                reason=f"{drift_item.category} {drift_item.dimension} is {abs(drift_item.drift_pct)*100:.1f}% under target",
                current_value=float(h.market_value),
                suggested_change=round(buy_amount, 2),
                dimension=drift_item.dimension,
                category=drift_item.category,
                account_name=acct_name,
                account_type=acct_type,
                account_id=str(h.account_id),
                is_tax_advantaged=acct_type in TAX_ADVANTAGED_TYPES,
                wash_sale_warning=wash_warning,
            ))
        return suggestions

    # Distribute buys across holdings proportionally, prefer accounts with cash
    group_mv = sum(float(h.market_value) for h in group)
    remaining = buy_from_cash

    for h in group:
        if remaining < MIN_TRADE:
            break

        acct_id = str(h.account_id)
        acct = accounts.get(acct_id)
        acct_cash = cash_by_account.get(acct_id, 0)
        acct_name = acct.account_name if acct else "Unknown"
        acct_type = acct.account_type if acct else "unknown"

        share = float(h.market_value) / group_mv if group_mv else 1 / len(group)
        buy_amount = min(buy_from_cash * share, acct_cash)
        if buy_amount < MIN_TRADE:
            continue

        wash_warning = ""
        ws = wash_windows.get(h.ticker)
        if ws:
            wash_warning = f"Buying may trigger wash sale (window ends {ws.window_end.isoformat()})"

        reason = f"{drift_item.category} {drift_item.dimension} is {abs(drift_item.drift_pct)*100:.1f}% under target (using cash)"

        suggestions.append(RebalanceSuggestion(
            ticker=h.ticker,
            action="buy",
            reason=reason,
            current_value=float(h.market_value),
            suggested_change=round(buy_amount, 2),
            dimension=drift_item.dimension,
            category=drift_item.category,
            account_name=acct_name,
            account_type=acct_type,
            account_id=acct_id,
            is_tax_advantaged=acct_type in TAX_ADVANTAGED_TYPES,
            wash_sale_warning=wash_warning,
        ))

        # Deduct cash used
        cash_by_account[acct_id] = acct_cash - buy_amount
        remaining -= buy_amount

    return suggestions


def _select_lots_for_sell(
    lots: list[TaxLot],
    sell_amount: float,
    current_price: float,
    is_tax_advantaged: bool,
    today: date,
) -> tuple[str, list[dict], float]:
    """Select which tax lots to sell, optimizing for tax efficiency.

    Returns: (tax_strategy, selected_lots, estimated_tax)
    """
    if not lots or current_price <= 0:
        return ("", [], 0.0)

    if is_tax_advantaged:
        # No tax impact — just pick any lots
        return ("tax_free", [], 0.0)

    shares_to_sell = sell_amount / current_price

    # Separate loss lots and gain lots
    loss_lots = [l for l in lots if float(l.unrealized_gain) < 0]
    gain_lots = [l for l in lots if float(l.unrealized_gain) >= 0]

    # Strategy: sell loss lots first (tax-loss harvesting), then LT gain lots, then ST gain lots
    if loss_lots:
        tax_strategy = "loss_harvest"
        # Sort losses: biggest losses first
        sorted_lots = sorted(loss_lots, key=lambda l: float(l.unrealized_gain))
        # Then append gain lots: LT first, then by highest cost basis
        sorted_lots += sorted(gain_lots, key=lambda l: (
            0 if (today - l.acquired_date).days >= LONG_TERM_DAYS else 1,
            -float(l.cost_basis_per_share),
        ))
    else:
        tax_strategy = "long_term_preferred"
        # No losses to harvest — prefer LT gains (lower tax rate), then highest cost basis
        sorted_lots = sorted(lots, key=lambda l: (
            0 if (today - l.acquired_date).days >= LONG_TERM_DAYS else 1,
            -float(l.cost_basis_per_share),
        ))

    # Select lots
    selected = []
    remaining_shares = shares_to_sell
    total_tax = 0.0

    for lot in sorted_lots:
        if remaining_shares <= 0:
            break

        lot_qty = float(lot.quantity)
        sell_qty = min(remaining_shares, lot_qty)
        cost = sell_qty * float(lot.cost_basis_per_share)
        proceeds = sell_qty * current_price
        gain = proceeds - cost
        is_lt = (today - lot.acquired_date).days >= LONG_TERM_DAYS
        rate = LONG_TERM_RATE if is_lt else SHORT_TERM_RATE
        tax = gain * rate if gain > 0 else gain * rate  # negative tax = tax benefit

        selected.append({
            "lot_id": str(lot.id),
            "acquired_date": lot.acquired_date.isoformat(),
            "quantity": round(sell_qty, 4),
            "cost_basis_per_share": float(lot.cost_basis_per_share),
            "proceeds": round(proceeds, 2),
            "gain_loss": round(gain, 2),
            "is_long_term": is_lt,
            "tax_impact": round(tax, 2),
        })
        total_tax += tax
        remaining_shares -= sell_qty

    return (tax_strategy, selected, total_tax)


def _pct_long_term(lots: list[TaxLot], today: date) -> float:
    """What percentage of shares in these lots are long-term?"""
    if not lots:
        return 0.0
    total = sum(float(l.quantity) for l in lots)
    if total == 0:
        return 0.0
    lt = sum(float(l.quantity) for l in lots if (today - l.acquired_date).days >= LONG_TERM_DAYS)
    return lt / total


def _deduplicate_suggestions(suggestions: list[RebalanceSuggestion]) -> list[RebalanceSuggestion]:
    """Deduplicate suggestions by ticker+account+action."""
    combined: dict[str, RebalanceSuggestion] = {}
    for s in suggestions:
        key = f"{s.ticker}_{s.account_id}_{s.action}"
        if key in combined:
            existing = combined[key]
            existing.suggested_change += s.suggested_change
            existing.estimated_tax += s.estimated_tax
            if s.reason not in existing.reason:
                existing.reason += f"; {s.reason}"
            existing.lots_to_sell.extend(s.lots_to_sell)
            if s.wash_sale_warning and not existing.wash_sale_warning:
                existing.wash_sale_warning = s.wash_sale_warning
        else:
            combined[key] = s

    # Round final values
    for s in combined.values():
        s.suggested_change = round(s.suggested_change, 2)
        s.estimated_tax = round(s.estimated_tax, 2)

    return list(combined.values())
