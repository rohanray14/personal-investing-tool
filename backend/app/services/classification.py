"""3D Stock Classification: Style x Market Cap x Sector."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.holding import Holding
from app.models.stock_metadata import StockMetadata

# Market cap thresholds (in billions)
LARGE_CAP_THRESHOLD = 10_000_000_000
MID_CAP_THRESHOLD = 2_000_000_000

# PE ratio thresholds for style classification
GROWTH_PE_THRESHOLD = 25
VALUE_PE_THRESHOLD = 15


def classify_style(pe_ratio: float | None, dividend_yield: float | None) -> str:
    if pe_ratio is None:
        return "hybrid"
    if pe_ratio > GROWTH_PE_THRESHOLD:
        return "growth"
    if pe_ratio < VALUE_PE_THRESHOLD:
        return "value"
    if dividend_yield and dividend_yield > 0.03:
        return "value"
    return "hybrid"


def classify_market_cap(market_cap_value: float | None) -> str:
    if market_cap_value is None:
        return "large"
    if market_cap_value >= LARGE_CAP_THRESHOLD:
        return "large"
    if market_cap_value >= MID_CAP_THRESHOLD:
        return "mid"
    return "small"


async def classify_holding(holding: Holding, db: AsyncSession) -> Holding:
    result = await db.execute(
        select(StockMetadata).where(StockMetadata.ticker == holding.ticker)
    )
    meta = result.scalar_one_or_none()
    if meta:
        holding.style = meta.style or classify_style(
            float(meta.pe_ratio) if meta.pe_ratio else None,
            float(meta.dividend_yield) if meta.dividend_yield else None,
        )
        holding.market_cap = meta.market_cap_category or classify_market_cap(
            float(meta.market_cap_value) if meta.market_cap_value else None
        )
        holding.sector = meta.sector
    return holding


async def classify_all_holdings(user_id, db: AsyncSession):
    result = await db.execute(select(Holding).where(Holding.user_id == user_id))
    holdings = result.scalars().all()
    for h in holdings:
        await classify_holding(h, db)
    await db.commit()
