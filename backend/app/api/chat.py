import json
import uuid
from datetime import datetime

import anthropic
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.models.risk_profile import RiskProfile
from app.models.target_allocation import TargetAllocation
from app.models.account import Account
from app.models.holding import Holding
from app.models.tax_lot import TaxLot

router = APIRouter()

ONBOARDING_SYSTEM = """You are a friendly, conversational financial advisor helping a new user set up their investment profile. Your job is to understand who they are financially so you can build a personalized investment strategy.

Ask questions ONE AT A TIME. Be warm, conversational, and brief. Don't lecture — just ask the next question naturally based on what they've said. Use their name if they give it.

You need to learn these things (don't ask them all at once — weave them into natural conversation):
1. Age range (20s, 30s, 40s, 50s, 60s+)
2. Primary investment goal (retirement, wealth building, house down payment, education, financial independence)
3. Investment timeline (when do they need this money?)
4. Annual income range (rough — under 50k, 50-100k, 100-200k, 200k+)
5. Income stability (stable salary, variable/commission, self-employed, retired)
6. Existing investments/assets outside this tool (none, some, significant)
7. Risk comfort — how they feel about market volatility
8. Loss reaction — market drops 20% in a month, what do they do? (sell some, hold steady, buy more)
9. Investment experience (new to investing, some experience, very experienced)
10. How hands-on they want to be (fully automated, review suggestions, active management)
11. Tax situation awareness (do they think about tax implications when investing?)
12. Any sectors/themes they care about or want to avoid

Start with a warm greeting and ask their first question. Keep each message to 2-3 sentences max.

IMPORTANT: When you have gathered enough information (at least 8-10 data points), tell the user you have what you need and provide a brief summary of their profile. Then on a NEW LINE at the very end of your message, output a JSON block in exactly this format:

```json
{"complete": true, "profile": {"investment_horizon": "short|medium|long", "risk_tolerance": "conservative|moderate|aggressive", "income_stability": "stable|variable|retired", "loss_reaction": "sell|hold|buy_more", "experience_level": "beginner|intermediate|advanced", "computed_score": <number 0-100>, "target_allocation": {"style_growth": <0-1>, "style_value": <0-1>, "style_hybrid": <0-1>, "cap_large": <0-1>, "cap_mid": <0-1>, "cap_small": <0-1>, "sectors": {"technology": <0-1>, "financials": <0-1>, "health_care": <0-1>, "consumer_discretionary": <0-1>, "energy": <0-1>, "consumer_staples": <0-1>, "industrials": <0-1>, "real_estate": <0-1>, "utilities": <0-1>, "materials": <0-1>, "communication_services": <0-1>}}}}
```

The computed_score should reflect overall risk appetite: 0=ultra conservative, 100=ultra aggressive. Allocations must sum to 1.0 within each dimension (style, cap). Sector allocations must sum to 1.0.

Tailor the allocation to match what you learned:
- Conservative → more value, more large cap, more bonds-friendly sectors (utilities, staples, health care)
- Aggressive → more growth, more mid/small cap, more tech/discretionary
- Moderate → balanced blend

Do NOT output the JSON until you have enough information. Do NOT mention the JSON to the user."""

PORTFOLIO_SYSTEM = """You are an AI portfolio advisor for a personal investing tool. You have access to the user's real portfolio data provided below. Be concise, specific, and actionable. Reference their actual holdings, numbers, and allocations.

You can help with:
- Explaining why positions moved or performed a certain way
- Tax strategy (which lots to sell, wash sale awareness, LTCG timing)
- Rebalancing advice based on their target allocation vs actual
- Whether to buy/sell specific positions
- General investing education, adapted to their level
- Portfolio health assessment

Always ground your answers in their actual data. Don't give generic advice — be specific to their portfolio. Keep responses focused and under 200 words unless they ask for detail."""


class ChatMessage(BaseModel):
    role: str  # "user" or "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]


class OnboardingComplete(BaseModel):
    investment_horizon: str
    risk_tolerance: str
    income_stability: str
    loss_reaction: str
    experience_level: str
    computed_score: int
    target_allocation: dict


def get_client() -> anthropic.Anthropic:
    if not settings.anthropic_api_key:
        raise HTTPException(status_code=500, detail="Anthropic API key not configured")
    return anthropic.Anthropic(api_key=settings.anthropic_api_key)


@router.post("/onboarding")
async def chat_onboarding(
    req: ChatRequest,
    user: User = Depends(get_current_user),
):
    """Conversational onboarding to build risk profile."""
    client = get_client()

    messages = [{"role": m.role, "content": m.content} for m in req.messages]

    response = client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=1024,
        system=ONBOARDING_SYSTEM,
        messages=messages,
    )

    text = response.content[0].text
    return {"role": "assistant", "content": text}


@router.post("/onboarding/complete")
async def complete_onboarding(
    data: OnboardingComplete,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Save the extracted risk profile and target allocation from onboarding."""
    # Check if profile already exists
    existing = await db.execute(
        select(RiskProfile).where(RiskProfile.user_id == user.id)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Risk profile already exists")

    profile = RiskProfile(
        user_id=user.id,
        investment_horizon=data.investment_horizon,
        risk_tolerance=data.risk_tolerance,
        income_stability=data.income_stability,
        loss_reaction=data.loss_reaction,
        experience_level=data.experience_level,
        computed_score=data.computed_score,
    )
    db.add(profile)

    alloc = data.target_allocation
    target = TargetAllocation(
        user_id=user.id,
        style_growth=alloc.get("style_growth", 0.33),
        style_value=alloc.get("style_value", 0.34),
        style_hybrid=alloc.get("style_hybrid", 0.33),
        cap_large=alloc.get("cap_large", 0.6),
        cap_mid=alloc.get("cap_mid", 0.25),
        cap_small=alloc.get("cap_small", 0.15),
        sectors=alloc.get("sectors", {}),
    )
    db.add(target)

    await db.commit()
    return {"status": "ok", "computed_score": data.computed_score}


@router.post("/portfolio")
async def chat_portfolio(
    req: ChatRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Portfolio advisor chat with full context, streamed via SSE."""
    client = get_client()

    # Load portfolio context
    context = await _build_portfolio_context(user.id, db)

    messages = [{"role": m.role, "content": m.content} for m in req.messages]

    def generate():
        with client.messages.stream(
            model="claude-sonnet-4-20250514",
            max_tokens=1024,
            system=PORTFOLIO_SYSTEM + "\n\n" + context,
            messages=messages,
        ) as stream:
            for text in stream.text_stream:
                # SSE format: each chunk is a data line
                escaped = json.dumps(text)
                yield f"data: {escaped}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/has-profile")
async def has_profile(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Check if user has completed onboarding."""
    result = await db.execute(
        select(RiskProfile).where(RiskProfile.user_id == user.id)
    )
    profile = result.scalar_one_or_none()
    return {"has_profile": profile is not None}


async def _build_portfolio_context(user_id: uuid.UUID, db: AsyncSession) -> str:
    """Build a text summary of the user's portfolio for the AI."""
    # Accounts
    acct_result = await db.execute(select(Account).where(Account.user_id == user_id))
    accounts = acct_result.scalars().all()

    # Holdings
    hold_result = await db.execute(select(Holding).where(Holding.user_id == user_id))
    holdings = hold_result.scalars().all()

    # Tax lots
    lot_result = await db.execute(select(TaxLot).where(TaxLot.user_id == user_id))
    tax_lots = lot_result.scalars().all()

    # Risk profile
    profile_result = await db.execute(select(RiskProfile).where(RiskProfile.user_id == user_id))
    profile = profile_result.scalar_one_or_none()

    # Target allocation
    alloc_result = await db.execute(select(TargetAllocation).where(TargetAllocation.user_id == user_id))
    target = alloc_result.scalar_one_or_none()

    lines = ["## USER'S PORTFOLIO DATA\n"]

    # Accounts summary
    total_value = sum(float(a.total_value) for a in accounts)
    total_cash = sum(float(a.cash_balance) for a in accounts)
    lines.append(f"**Total portfolio value:** ${total_value:,.2f}")
    lines.append(f"**Total cash:** ${total_cash:,.2f}")
    lines.append(f"**Accounts:** {len(accounts)}")
    for a in accounts:
        lines.append(f"  - {a.account_name or a.account_type}: ${float(a.total_value):,.2f} (cash: ${float(a.cash_balance):,.2f})")
    lines.append("")

    # Holdings
    if holdings:
        total_gain = sum(float(h.unrealized_gain) for h in holdings)
        lines.append(f"**Holdings ({len(holdings)} positions, total unrealized P&L: ${total_gain:,.2f}):**")
        for h in sorted(holdings, key=lambda x: float(x.market_value), reverse=True):
            pct = float(h.unrealized_gain_pct) * 100
            weight = (float(h.market_value) / total_value * 100) if total_value else 0
            lines.append(
                f"  - {h.ticker}: {float(h.quantity)} shares @ ${float(h.current_price):,.2f} "
                f"(MV: ${float(h.market_value):,.2f}, P&L: ${float(h.unrealized_gain):,.2f} / {pct:+.1f}%, "
                f"weight: {weight:.1f}%, style: {h.style}, cap: {h.market_cap}, sector: {h.sector})"
            )
        lines.append("")

    # Tax lots summary
    if tax_lots:
        lt_lots = [l for l in tax_lots if l.is_long_term]
        st_lots = [l for l in tax_lots if not l.is_long_term]
        approaching = [l for l in st_lots if l.days_until_long_term and l.days_until_long_term <= 60]
        loss_lots = [l for l in tax_lots if float(l.unrealized_gain) < 0]

        lines.append(f"**Tax lots:** {len(tax_lots)} total ({len(lt_lots)} long-term, {len(st_lots)} short-term)")
        if approaching:
            lines.append(f"  - {len(approaching)} lots approaching long-term status within 60 days")
        if loss_lots:
            total_loss = sum(float(l.unrealized_gain) for l in loss_lots)
            lines.append(f"  - {len(loss_lots)} lots with unrealized losses totaling ${total_loss:,.2f}")
        lines.append("")

    # Risk profile
    if profile:
        lines.append(f"**Risk profile:** score {profile.computed_score}/100, "
                     f"horizon: {profile.investment_horizon}, tolerance: {profile.risk_tolerance}, "
                     f"experience: {profile.experience_level}")

    # Target allocation
    if target:
        lines.append(f"**Target allocation:** growth {float(target.style_growth)*100:.0f}% / "
                     f"value {float(target.style_value)*100:.0f}% / hybrid {float(target.style_hybrid)*100:.0f}% | "
                     f"large {float(target.cap_large)*100:.0f}% / mid {float(target.cap_mid)*100:.0f}% / "
                     f"small {float(target.cap_small)*100:.0f}%")

    return "\n".join(lines)
