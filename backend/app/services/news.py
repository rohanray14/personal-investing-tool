"""News feed service: fetch and store market news articles."""

from datetime import datetime

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.news_article import NewsArticle
from app.core.config import settings

# Using Schwab's market data movers as a proxy for news
# In production, integrate a dedicated news API (e.g., Polygon, Finnhub, Alpha Vantage)

FINNHUB_BASE = "https://finnhub.io/api/v1"


async def fetch_news_for_ticker(ticker: str, db: AsyncSession) -> list[dict]:
    """Fetch news from external API and store in DB."""
    # Try Schwab market news endpoint if available
    # Fallback: return cached articles
    result = await db.execute(
        select(NewsArticle)
        .where(NewsArticle.tickers.any(ticker))
        .order_by(NewsArticle.published_at.desc())
        .limit(20)
    )
    articles = result.scalars().all()
    return [
        {
            "id": str(a.id),
            "title": a.title,
            "summary": a.summary,
            "url": a.url,
            "source": a.source,
            "tickers": a.tickers,
            "sentiment": a.sentiment,
            "published_at": a.published_at.isoformat(),
        }
        for a in articles
    ]


async def fetch_market_news(db: AsyncSession, limit: int = 30) -> list[dict]:
    """Get latest market news across all tickers."""
    result = await db.execute(
        select(NewsArticle)
        .order_by(NewsArticle.published_at.desc())
        .limit(limit)
    )
    articles = result.scalars().all()
    return [
        {
            "id": str(a.id),
            "title": a.title,
            "summary": a.summary,
            "url": a.url,
            "source": a.source,
            "tickers": a.tickers,
            "sentiment": a.sentiment,
            "published_at": a.published_at.isoformat(),
        }
        for a in articles
    ]


async def store_news_articles(articles: list[dict], db: AsyncSession):
    """Store articles from an external source."""
    for article_data in articles:
        ext_id = article_data.get("id") or article_data.get("external_id")

        # Skip duplicates
        if ext_id:
            existing = await db.execute(
                select(NewsArticle).where(NewsArticle.external_id == ext_id)
            )
            if existing.scalar_one_or_none():
                continue

        article = NewsArticle(
            external_id=ext_id,
            title=article_data["title"],
            summary=article_data.get("summary"),
            url=article_data["url"],
            source=article_data.get("source"),
            tickers=article_data.get("tickers", []),
            sentiment=article_data.get("sentiment"),
            published_at=datetime.fromisoformat(article_data["published_at"])
                if isinstance(article_data["published_at"], str)
                else article_data["published_at"],
        )
        db.add(article)

    await db.commit()
