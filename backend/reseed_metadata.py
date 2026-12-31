"""Re-seed stock metadata and reclassify holdings."""
import asyncio
from sqlalchemy import text, select
from app.core.database import async_session
from app.models.stock_metadata import StockMetadata
from app.models.holding import Holding
from app.services.classification import classify_holding

# Import stock_meta from seed module
import importlib.util
spec = importlib.util.spec_from_file_location("seed", "seed.py")
seed_mod = importlib.util.module_from_spec(spec)

# We need to extract stock_meta without running seed's __main__
# So we'll just read the HOLDINGS/stock_meta by importing the module partially
# Easier: just call seed's async function logic for metadata only

async def main():
    async with async_session() as db:
        # Clear existing metadata
        await db.execute(text("DELETE FROM stock_metadata"))
        await db.flush()

        # We need the stock_meta list - import it by loading seed.py's global scope
        # but not running asyncio.run(seed())
        import seed as seed_module
        stock_meta = seed_module.__dict__.get("stock_meta", None)

        if stock_meta is None:
            # Fallback: get it from the HOLDINGS section
            print("Could not find stock_meta in seed module")
            return

        seen = set()
        count = 0
        for ticker, name, sector, industry, cap, style, div_yield, pe, beta in stock_meta:
            if ticker in seen:
                continue
            seen.add(ticker)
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
            count += 1

        await db.flush()
        print(f"Inserted {count} stock metadata entries")

        # Reclassify all holdings
        result = await db.execute(select(Holding))
        holdings = result.scalars().all()
        classified = 0
        for h in holdings:
            old = (h.style, h.market_cap, h.sector)
            await classify_holding(h, db)
            new = (h.style, h.market_cap, h.sector)
            if old != new:
                classified += 1
                print(f"  {h.ticker}: {old} -> {new}")

        await db.commit()
        print(f"Reclassified {classified} holdings")
        print("Done!")


if __name__ == "__main__":
    asyncio.run(main())
