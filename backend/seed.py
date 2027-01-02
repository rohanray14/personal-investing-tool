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

# ticker, name, sector, industry, cap, style, dividend_yield, pe_ratio, beta
STOCK_METADATA = [
    # ── Mega/Large Cap Stocks ──
    ("AAPL", "Apple Inc.", "technology", "Consumer Electronics", "large", "growth", 0.44, 32.5, 1.21),
    ("MSFT", "Microsoft Corporation", "technology", "Software—Infrastructure", "large", "growth", 0.72, 37.8, 0.89),
    ("NVDA", "NVIDIA Corporation", "technology", "Semiconductors", "large", "growth", 0.03, 65.0, 1.72),
    ("GOOGL", "Alphabet Inc.", "communication_services", "Internet Content & Information", "large", "growth", 0.46, 25.8, 1.08),
    ("GOOG", "Alphabet Inc. Class C", "communication_services", "Internet Content & Information", "large", "growth", 0.0, 25.8, 1.08),
    ("AMZN", "Amazon.com Inc.", "consumer_discretionary", "Internet Retail", "large", "growth", 0.0, 62.4, 1.18),
    ("META", "Meta Platforms Inc.", "communication_services", "Internet Content & Information", "large", "growth", 0.35, 28.4, 1.22),
    ("TSLA", "Tesla Inc.", "consumer_discretionary", "Auto Manufacturers", "large", "growth", 0.0, 72.5, 1.95),
    ("BRK.B", "Berkshire Hathaway Inc. Class B", "financials", "Insurance—Diversified", "large", "value", 0.0, 9.5, 0.55),
    ("BRK.A", "Berkshire Hathaway Inc. Class A", "financials", "Insurance—Diversified", "large", "value", 0.0, 9.5, 0.55),
    ("LLY", "Eli Lilly and Company", "health_care", "Drug Manufacturers—General", "large", "growth", 0.68, 115.0, 0.42),
    ("AVGO", "Broadcom Inc.", "technology", "Semiconductors", "large", "growth", 1.24, 35.0, 1.15),
    ("JPM", "JPMorgan Chase & Co.", "financials", "Banks—Diversified", "large", "value", 2.08, 12.1, 1.15),
    ("V", "Visa Inc.", "financials", "Credit Services", "large", "growth", 0.75, 31.2, 0.95),
    ("MA", "Mastercard Inc.", "financials", "Credit Services", "large", "growth", 0.57, 36.5, 1.05),
    ("UNH", "UnitedHealth Group Inc.", "health_care", "Healthcare Plans", "large", "growth", 1.42, 22.0, 0.68),
    ("XOM", "Exxon Mobil Corporation", "energy", "Oil & Gas Integrated", "large", "value", 3.42, 14.2, 0.85),
    ("COST", "Costco Wholesale Corporation", "consumer_staples", "Discount Stores", "large", "growth", 0.53, 52.1, 0.78),
    ("HD", "The Home Depot Inc.", "consumer_discretionary", "Home Improvement Retail", "large", "growth", 2.35, 25.5, 1.02),
    ("PG", "Procter & Gamble Co.", "consumer_staples", "Household & Personal Products", "large", "value", 2.45, 26.8, 0.42),
    ("JNJ", "Johnson & Johnson", "health_care", "Drug Manufacturers—General", "large", "value", 3.05, 15.8, 0.55),
    ("ABBV", "AbbVie Inc.", "health_care", "Drug Manufacturers—General", "large", "value", 3.56, 18.2, 0.65),
    ("WMT", "Walmart Inc.", "consumer_staples", "Discount Stores", "large", "value", 1.35, 28.0, 0.52),
    ("NFLX", "Netflix Inc.", "communication_services", "Entertainment", "large", "growth", 0.0, 45.2, 1.35),
    ("BAC", "Bank of America Corp.", "financials", "Banks—Diversified", "large", "value", 2.42, 11.5, 1.35),
    ("CRM", "Salesforce Inc.", "technology", "Software—Application", "large", "growth", 0.56, 30.0, 1.15),
    ("AMD", "Advanced Micro Devices Inc.", "technology", "Semiconductors", "large", "growth", 0.0, 48.0, 1.65),
    ("ORCL", "Oracle Corporation", "technology", "Software—Infrastructure", "large", "growth", 1.05, 32.0, 0.95),
    ("ADBE", "Adobe Inc.", "technology", "Software—Application", "large", "growth", 0.0, 42.0, 1.15),
    ("KO", "The Coca-Cola Company", "consumer_staples", "Beverages—Non-Alcoholic", "large", "value", 2.85, 25.0, 0.58),
    ("PEP", "PepsiCo Inc.", "consumer_staples", "Beverages—Non-Alcoholic", "large", "value", 2.72, 24.0, 0.60),
    ("MRK", "Merck & Co. Inc.", "health_care", "Drug Manufacturers—General", "large", "value", 2.48, 15.0, 0.42),
    ("TMO", "Thermo Fisher Scientific Inc.", "health_care", "Diagnostics & Research", "large", "growth", 0.22, 30.0, 0.85),
    ("CSCO", "Cisco Systems Inc.", "technology", "Communication Equipment", "large", "value", 2.68, 15.5, 0.88),
    ("ACN", "Accenture plc", "technology", "IT Consulting & Other Services", "large", "growth", 1.65, 28.0, 1.05),
    ("DIS", "The Walt Disney Company", "communication_services", "Entertainment", "large", "hybrid", 0.0, 38.5, 1.15),
    ("BA", "The Boeing Company", "industrials", "Aerospace & Defense", "large", "hybrid", 0.0, None, 1.42),
    ("INTC", "Intel Corporation", "technology", "Semiconductors", "large", "value", 1.56, None, 1.05),
    ("IBM", "International Business Machines Corp.", "technology", "IT Consulting & Other Services", "large", "value", 3.25, 22.0, 0.72),
    ("GS", "Goldman Sachs Group Inc.", "financials", "Capital Markets", "large", "growth", 2.15, 14.5, 1.35),
    ("MS", "Morgan Stanley", "financials", "Capital Markets", "large", "growth", 3.42, 13.0, 1.42),
    ("T", "AT&T Inc.", "communication_services", "Telecom Services", "large", "value", 5.15, 8.5, 0.72),
    ("VZ", "Verizon Communications Inc.", "communication_services", "Telecom Services", "large", "value", 6.25, 9.0, 0.42),
    ("CMCSA", "Comcast Corporation", "communication_services", "Entertainment", "large", "value", 2.95, 11.5, 0.95),
    ("CVX", "Chevron Corporation", "energy", "Oil & Gas Integrated", "large", "value", 3.85, 13.5, 0.95),
    ("COP", "ConocoPhillips", "energy", "Oil & Gas E&P", "large", "value", 1.85, 12.0, 1.15),
    ("NEE", "NextEra Energy Inc.", "utilities", "Utilities—Regulated Electric", "large", "growth", 2.55, 22.0, 0.52),
    ("LIN", "Linde plc", "materials", "Specialty Chemicals", "large", "growth", 1.22, 32.0, 0.85),
    ("UNP", "Union Pacific Corporation", "industrials", "Railroads", "large", "value", 2.05, 22.0, 0.95),
    ("HON", "Honeywell International Inc.", "industrials", "Diversified Industrials", "large", "hybrid", 2.08, 22.5, 1.02),
    ("RTX", "RTX Corporation", "industrials", "Aerospace & Defense", "large", "value", 2.15, 18.0, 0.68),
    ("CAT", "Caterpillar Inc.", "industrials", "Farm & Heavy Construction Machinery", "large", "value", 1.65, 16.0, 1.08),
    ("GE", "GE Aerospace", "industrials", "Aerospace & Defense", "large", "growth", 0.62, 35.0, 1.18),
    ("LOW", "Lowe's Companies Inc.", "consumer_discretionary", "Home Improvement Retail", "large", "growth", 1.85, 20.0, 1.08),
    ("TJX", "The TJX Companies Inc.", "consumer_discretionary", "Apparel Retail", "large", "growth", 1.28, 26.0, 0.88),
    ("NKE", "Nike Inc.", "consumer_discretionary", "Footwear & Accessories", "large", "hybrid", 1.55, 28.0, 1.05),
    ("SBUX", "Starbucks Corporation", "consumer_discretionary", "Restaurants", "large", "hybrid", 2.45, 25.0, 0.95),
    ("MCD", "McDonald's Corporation", "consumer_discretionary", "Restaurants", "large", "value", 2.15, 25.0, 0.68),
    ("AXP", "American Express Company", "financials", "Credit Services", "large", "growth", 1.05, 19.0, 1.22),
    ("SCHW", "Charles Schwab Corporation", "financials", "Capital Markets", "large", "growth", 1.28, 22.0, 1.25),
    ("C", "Citigroup Inc.", "financials", "Banks—Diversified", "large", "value", 3.25, 9.5, 1.32),
    ("WFC", "Wells Fargo & Company", "financials", "Banks—Diversified", "large", "value", 2.55, 11.0, 1.15),
    ("BLK", "BlackRock Inc.", "financials", "Asset Management", "large", "growth", 2.15, 22.0, 1.18),
    ("SPGI", "S&P Global Inc.", "financials", "Financial Data & Stock Exchanges", "large", "growth", 0.72, 38.0, 1.05),
    ("PFE", "Pfizer Inc.", "health_care", "Drug Manufacturers—General", "large", "value", 5.82, 10.0, 0.65),
    ("ABT", "Abbott Laboratories", "health_care", "Medical Devices", "large", "hybrid", 1.85, 24.0, 0.78),
    ("DHR", "Danaher Corporation", "health_care", "Diagnostics & Research", "large", "growth", 0.42, 28.0, 0.82),
    ("BMY", "Bristol-Myers Squibb Company", "health_care", "Drug Manufacturers—General", "large", "value", 4.55, 8.5, 0.55),
    ("AMGN", "Amgen Inc.", "health_care", "Drug Manufacturers—General", "large", "value", 3.08, 15.5, 0.62),
    ("MDT", "Medtronic plc", "health_care", "Medical Devices", "large", "value", 3.25, 16.0, 0.72),
    ("ISRG", "Intuitive Surgical Inc.", "health_care", "Medical Instruments & Supplies", "large", "growth", 0.0, 72.0, 1.02),
    ("NOW", "ServiceNow Inc.", "technology", "Software—Application", "large", "growth", 0.0, 60.0, 1.08),
    ("INTU", "Intuit Inc.", "technology", "Software—Application", "large", "growth", 0.62, 35.0, 1.02),
    ("UBER", "Uber Technologies Inc.", "technology", "Software—Application", "large", "growth", 0.0, 75.0, 1.42),
    ("SNOW", "Snowflake Inc.", "technology", "Software—Infrastructure", "large", "growth", 0.0, None, 1.55),
    ("PANW", "Palo Alto Networks Inc.", "technology", "Software—Infrastructure", "large", "growth", 0.0, 50.0, 1.15),
    ("CRWD", "CrowdStrike Holdings Inc.", "technology", "Software—Infrastructure", "large", "growth", 0.0, 95.0, 1.35),
    ("SQ", "Block Inc.", "financials", "Software—Infrastructure", "mid", "growth", 0.0, None, 1.78),
    ("SHOP", "Shopify Inc.", "technology", "Software—Application", "large", "growth", 0.0, 70.0, 1.65),
    ("PLTR", "Palantir Technologies Inc.", "technology", "Software—Application", "mid", "growth", 0.0, 200.0, 1.65),
    ("COIN", "Coinbase Global Inc.", "financials", "Capital Markets", "mid", "growth", 0.0, None, 2.15),
    ("MSTR", "MicroStrategy Inc.", "technology", "Software—Application", "mid", "growth", 0.0, None, 2.85),
    # ── Mid Cap Stocks ──
    ("O", "Realty Income Corporation", "real_estate", "REIT—Retail", "mid", "value", 5.65, 40.2, 0.68),
    ("RIVN", "Rivian Automotive Inc.", "consumer_discretionary", "Auto Manufacturers", "mid", "growth", 0.0, None, 1.85),
    ("DKNG", "DraftKings Inc.", "consumer_discretionary", "Gambling", "mid", "growth", 0.0, None, 1.65),
    ("RKLB", "Rocket Lab USA Inc.", "industrials", "Aerospace & Defense", "small", "growth", 0.0, None, 1.75),
    ("SOFI", "SoFi Technologies Inc.", "financials", "Credit Services", "mid", "growth", 0.0, None, 1.55),
    ("HOOD", "Robinhood Markets Inc.", "financials", "Capital Markets", "mid", "growth", 0.0, None, 1.65),
    ("ARM", "Arm Holdings plc", "technology", "Semiconductors", "large", "growth", 0.0, 95.0, 1.45),
    ("SMCI", "Super Micro Computer Inc.", "technology", "Computer Hardware", "mid", "growth", 0.0, 15.0, 1.85),
    ("MELI", "MercadoLibre Inc.", "consumer_discretionary", "Internet Retail", "large", "growth", 0.0, 55.0, 1.42),
    ("SE", "Sea Limited", "communication_services", "Internet Content & Information", "mid", "growth", 0.0, 25.0, 1.55),
    # ── Broad Market & Total Market ETFs ──
    ("VTI", "Vanguard Total Stock Market ETF", "diversified", "ETF—Broad Market", "large", "hybrid", 1.32, None, 1.0),
    ("SPY", "SPDR S&P 500 ETF Trust", "diversified", "ETF—Broad Market", "large", "hybrid", 1.25, None, 1.0),
    ("VOO", "Vanguard S&P 500 ETF", "diversified", "ETF—Broad Market", "large", "hybrid", 1.30, None, 1.0),
    ("IVV", "iShares Core S&P 500 ETF", "diversified", "ETF—Broad Market", "large", "hybrid", 1.28, None, 1.0),
    ("QQQ", "Invesco QQQ Trust", "technology", "ETF—Technology", "large", "growth", 0.55, None, 1.1),
    ("QQQM", "Invesco NASDAQ 100 ETF", "technology", "ETF—Technology", "large", "growth", 0.55, None, 1.1),
    ("VT", "Vanguard Total World Stock ETF", "diversified", "ETF—Global Equity", "large", "hybrid", 1.85, None, 0.95),
    ("VXUS", "Vanguard Total International Stock ETF", "diversified", "ETF—International", "large", "hybrid", 2.95, None, 0.85),
    ("ITOT", "iShares Core S&P Total U.S. Stock Market ETF", "diversified", "ETF—Broad Market", "large", "hybrid", 1.30, None, 1.0),
    ("SPTM", "SPDR Portfolio S&P 1500 Composite Stock Market ETF", "diversified", "ETF—Broad Market", "large", "hybrid", 1.28, None, 1.0),
    ("SPLG", "SPDR Portfolio S&P 500 ETF", "diversified", "ETF—Broad Market", "large", "hybrid", 1.28, None, 1.0),
    ("SCHB", "Schwab U.S. Broad Market ETF", "diversified", "ETF—Broad Market", "large", "hybrid", 1.30, None, 1.0),
    ("SCHX", "Schwab U.S. Large-Cap ETF", "diversified", "ETF—Large Cap", "large", "hybrid", 1.28, None, 1.0),
    ("VV", "Vanguard Large-Cap ETF", "diversified", "ETF—Large Cap", "large", "hybrid", 1.30, None, 1.0),
    ("MGK", "Vanguard Mega Cap Growth ETF", "diversified", "ETF—Large Cap Growth", "large", "growth", 0.55, None, 1.08),
    ("MGV", "Vanguard Mega Cap Value ETF", "diversified", "ETF—Large Cap Value", "large", "value", 2.15, None, 0.88),
    ("SCHG", "Schwab U.S. Large-Cap Growth ETF", "diversified", "ETF—Large Cap Growth", "large", "growth", 0.42, None, 1.1),
    ("SCHV", "Schwab U.S. Large-Cap Value ETF", "diversified", "ETF—Large Cap Value", "large", "value", 2.35, None, 0.88),
    ("VUG", "Vanguard Growth ETF", "diversified", "ETF—Large Cap Growth", "large", "growth", 0.48, None, 1.08),
    ("VTV", "Vanguard Value ETF", "diversified", "ETF—Large Cap Value", "large", "value", 2.42, None, 0.85),
    ("IWF", "iShares Russell 1000 Growth ETF", "diversified", "ETF—Large Cap Growth", "large", "growth", 0.55, None, 1.08),
    ("IWD", "iShares Russell 1000 Value ETF", "diversified", "ETF—Large Cap Value", "large", "value", 1.85, None, 0.88),
    ("IWB", "iShares Russell 1000 ETF", "diversified", "ETF—Large Cap", "large", "hybrid", 1.25, None, 1.0),
    ("RSP", "Invesco S&P 500 Equal Weight ETF", "diversified", "ETF—Broad Market", "large", "hybrid", 1.55, None, 1.02),
    # ── Mid/Small Cap ETFs ──
    ("VO", "Vanguard Mid-Cap ETF", "diversified", "ETF—Mid Cap", "mid", "hybrid", 1.42, None, 1.05),
    ("VB", "Vanguard Small-Cap ETF", "diversified", "ETF—Small Cap", "small", "hybrid", 1.55, None, 1.15),
    ("IJH", "iShares Core S&P Mid-Cap ETF", "diversified", "ETF—Mid Cap", "mid", "hybrid", 1.42, None, 1.05),
    ("IJR", "iShares Core S&P Small-Cap ETF", "diversified", "ETF—Small Cap", "small", "hybrid", 1.55, None, 1.15),
    ("IWM", "iShares Russell 2000 ETF", "diversified", "ETF—Small Cap", "small", "hybrid", 1.28, None, 1.22),
    ("VXF", "Vanguard Extended Market ETF", "diversified", "ETF—Mid/Small Cap", "mid", "hybrid", 1.35, None, 1.12),
    ("SCHA", "Schwab U.S. Small-Cap ETF", "diversified", "ETF—Small Cap", "small", "hybrid", 1.45, None, 1.18),
    ("SCHM", "Schwab U.S. Mid-Cap ETF", "diversified", "ETF—Mid Cap", "mid", "hybrid", 1.38, None, 1.05),
    ("MDY", "SPDR S&P Midcap 400 ETF Trust", "diversified", "ETF—Mid Cap", "mid", "hybrid", 1.35, None, 1.05),
    ("VBK", "Vanguard Small-Cap Growth ETF", "diversified", "ETF—Small Cap Growth", "small", "growth", 0.55, None, 1.22),
    ("VBR", "Vanguard Small-Cap Value ETF", "diversified", "ETF—Small Cap Value", "small", "value", 2.15, None, 1.12),
    ("VOT", "Vanguard Mid-Cap Growth ETF", "diversified", "ETF—Mid Cap Growth", "mid", "growth", 0.65, None, 1.08),
    ("VOE", "Vanguard Mid-Cap Value ETF", "diversified", "ETF—Mid Cap Value", "mid", "value", 2.08, None, 0.95),
    # ── Sector ETFs ──
    ("VGT", "Vanguard Information Technology ETF", "technology", "ETF—Technology", "large", "growth", 0.65, None, 1.12),
    ("XLK", "Technology Select Sector SPDR Fund", "technology", "ETF—Technology", "large", "growth", 0.68, None, 1.1),
    ("XLF", "Financial Select Sector SPDR Fund", "financials", "ETF—Financials", "large", "value", 1.55, None, 1.15),
    ("XLE", "Energy Select Sector SPDR Fund", "energy", "ETF—Energy", "large", "value", 3.45, None, 1.05),
    ("XLV", "Health Care Select Sector SPDR Fund", "health_care", "ETF—Health Care", "large", "hybrid", 1.42, None, 0.72),
    ("XLY", "Consumer Discretionary Select Sector SPDR Fund", "consumer_discretionary", "ETF—Consumer Discretionary", "large", "growth", 0.85, None, 1.12),
    ("XLP", "Consumer Staples Select Sector SPDR Fund", "consumer_staples", "ETF—Consumer Staples", "large", "value", 2.55, None, 0.58),
    ("XLI", "Industrial Select Sector SPDR Fund", "industrials", "ETF—Industrials", "large", "hybrid", 1.45, None, 1.02),
    ("XLB", "Materials Select Sector SPDR Fund", "materials", "ETF—Materials", "large", "hybrid", 1.85, None, 1.05),
    ("XLRE", "Real Estate Select Sector SPDR Fund", "real_estate", "ETF—Real Estate", "mid", "value", 3.25, None, 0.82),
    ("XLC", "Communication Services Select Sector SPDR Fund", "communication_services", "ETF—Communication Services", "large", "growth", 0.72, None, 1.05),
    ("XLU", "Utilities Select Sector SPDR Fund", "utilities", "ETF—Utilities", "large", "value", 2.95, None, 0.52),
    ("VNQ", "Vanguard Real Estate ETF", "real_estate", "ETF—Real Estate", "mid", "value", 3.65, None, 0.85),
    ("VHT", "Vanguard Health Care ETF", "health_care", "ETF—Health Care", "large", "hybrid", 1.28, None, 0.72),
    ("VFH", "Vanguard Financials ETF", "financials", "ETF—Financials", "large", "value", 1.85, None, 1.12),
    ("VDE", "Vanguard Energy ETF", "energy", "ETF—Energy", "large", "value", 3.25, None, 1.08),
    ("VIS", "Vanguard Industrials ETF", "industrials", "ETF—Industrials", "large", "hybrid", 1.42, None, 1.02),
    ("VCR", "Vanguard Consumer Discretionary ETF", "consumer_discretionary", "ETF—Consumer Discretionary", "large", "growth", 0.82, None, 1.1),
    ("VDC", "Vanguard Consumer Staples ETF", "consumer_staples", "ETF—Consumer Staples", "large", "value", 2.48, None, 0.58),
    ("VAW", "Vanguard Materials ETF", "materials", "ETF—Materials", "large", "hybrid", 1.75, None, 1.05),
    ("VOX", "Vanguard Communication Services ETF", "communication_services", "ETF—Communication Services", "large", "growth", 0.85, None, 1.02),
    ("VPU", "Vanguard Utilities ETF", "utilities", "ETF—Utilities", "large", "value", 2.85, None, 0.52),
    ("SMH", "VanEck Semiconductor ETF", "technology", "ETF—Semiconductors", "large", "growth", 0.65, None, 1.45),
    ("SOXX", "iShares Semiconductor ETF", "technology", "ETF—Semiconductors", "large", "growth", 0.72, None, 1.42),
    ("XBI", "SPDR S&P Biotech ETF", "health_care", "ETF—Biotech", "mid", "growth", 0.0, None, 1.25),
    ("IBB", "iShares Biotechnology ETF", "health_care", "ETF—Biotech", "large", "growth", 0.15, None, 0.95),
    ("ARKK", "ARK Innovation ETF", "technology", "ETF—Thematic", "mid", "growth", 0.0, None, 1.85),
    ("ARKW", "ARK Next Generation Internet ETF", "technology", "ETF—Thematic", "mid", "growth", 0.0, None, 1.65),
    # ── Dividend & Income ETFs ──
    ("SCHD", "Schwab U.S. Dividend Equity ETF", "diversified", "ETF—Dividend", "large", "value", 3.45, None, 0.82),
    ("VIG", "Vanguard Dividend Appreciation ETF", "diversified", "ETF—Dividend", "large", "hybrid", 1.75, None, 0.85),
    ("VYM", "Vanguard High Dividend Yield ETF", "diversified", "ETF—Dividend", "large", "value", 2.85, None, 0.82),
    ("DVY", "iShares Select Dividend ETF", "diversified", "ETF—Dividend", "large", "value", 3.42, None, 0.78),
    ("SDY", "SPDR S&P Dividend ETF", "diversified", "ETF—Dividend", "large", "value", 2.55, None, 0.78),
    ("DGRO", "iShares Core Dividend Growth ETF", "diversified", "ETF—Dividend", "large", "hybrid", 2.15, None, 0.88),
    ("NOBL", "ProShares S&P 500 Dividend Aristocrats ETF", "diversified", "ETF—Dividend", "large", "value", 2.08, None, 0.82),
    ("HDV", "iShares Core High Dividend ETF", "diversified", "ETF—Dividend", "large", "value", 3.55, None, 0.72),
    ("SPHD", "Invesco S&P 500 High Dividend Low Volatility ETF", "diversified", "ETF—Dividend", "large", "value", 4.05, None, 0.68),
    ("JEPI", "JPMorgan Equity Premium Income ETF", "diversified", "ETF—Covered Call", "large", "value", 7.25, None, 0.62),
    ("JEPQ", "JPMorgan Nasdaq Equity Premium Income ETF", "technology", "ETF—Covered Call", "large", "hybrid", 9.15, None, 0.75),
    ("DIVO", "Amplify CWP Enhanced Dividend Income ETF", "diversified", "ETF—Covered Call", "large", "value", 4.55, None, 0.72),
    ("XYLD", "Global X S&P 500 Covered Call ETF", "diversified", "ETF—Covered Call", "large", "value", 9.55, None, 0.55),
    ("QYLD", "Global X NASDAQ 100 Covered Call ETF", "technology", "ETF—Covered Call", "large", "value", 11.25, None, 0.55),
    # ── International ETFs ──
    ("EFA", "iShares MSCI EAFE ETF", "diversified", "ETF—International Developed", "large", "hybrid", 2.85, None, 0.85),
    ("EEM", "iShares MSCI Emerging Markets ETF", "diversified", "ETF—Emerging Markets", "large", "hybrid", 2.25, None, 0.92),
    ("VEA", "Vanguard FTSE Developed Markets ETF", "diversified", "ETF—International Developed", "large", "hybrid", 2.95, None, 0.85),
    ("VWO", "Vanguard FTSE Emerging Markets ETF", "diversified", "ETF—Emerging Markets", "large", "hybrid", 2.85, None, 0.95),
    ("IEFA", "iShares Core MSCI EAFE ETF", "diversified", "ETF—International Developed", "large", "hybrid", 2.75, None, 0.85),
    ("IEMG", "iShares Core MSCI Emerging Markets ETF", "diversified", "ETF—Emerging Markets", "large", "hybrid", 2.45, None, 0.92),
    ("IXUS", "iShares Core MSCI Total International Stock ETF", "diversified", "ETF—International", "large", "hybrid", 2.85, None, 0.88),
    ("SCHF", "Schwab International Equity ETF", "diversified", "ETF—International Developed", "large", "hybrid", 2.78, None, 0.85),
    ("SCHE", "Schwab Emerging Markets Equity ETF", "diversified", "ETF—Emerging Markets", "large", "hybrid", 2.55, None, 0.95),
    ("EWJ", "iShares MSCI Japan ETF", "diversified", "ETF—Japan", "large", "hybrid", 1.65, None, 0.78),
    ("FXI", "iShares China Large-Cap ETF", "diversified", "ETF—China", "large", "hybrid", 2.45, None, 1.05),
    ("KWEB", "KraneShares CSI China Internet ETF", "technology", "ETF—China Internet", "large", "growth", 0.35, None, 1.35),
    ("MCHI", "iShares MSCI China ETF", "diversified", "ETF—China", "large", "hybrid", 1.85, None, 1.08),
    ("INDA", "iShares MSCI India ETF", "diversified", "ETF—India", "large", "growth", 0.25, None, 0.92),
    # ── Bond ETFs ──
    ("BND", "Vanguard Total Bond Market ETF", "fixed_income", "ETF—Bonds", "large", "value", 3.45, None, 0.05),
    ("AGG", "iShares Core U.S. Aggregate Bond ETF", "fixed_income", "ETF—Bonds", "large", "value", 3.42, None, 0.05),
    ("SCHZ", "Schwab U.S. Aggregate Bond ETF", "fixed_income", "ETF—Bonds", "large", "value", 3.38, None, 0.05),
    ("TLT", "iShares 20+ Year Treasury Bond ETF", "fixed_income", "ETF—Treasury", "large", "value", 3.85, None, 0.15),
    ("IEF", "iShares 7-10 Year Treasury Bond ETF", "fixed_income", "ETF—Treasury", "large", "value", 3.25, None, 0.08),
    ("SHY", "iShares 1-3 Year Treasury Bond ETF", "fixed_income", "ETF—Treasury", "large", "value", 4.05, None, 0.02),
    ("VCSH", "Vanguard Short-Term Corporate Bond ETF", "fixed_income", "ETF—Corporate Bonds", "large", "value", 3.55, None, 0.08),
    ("VCIT", "Vanguard Intermediate-Term Corporate Bond ETF", "fixed_income", "ETF—Corporate Bonds", "large", "value", 3.85, None, 0.12),
    ("VGSH", "Vanguard Short-Term Treasury ETF", "fixed_income", "ETF—Treasury", "large", "value", 4.15, None, 0.02),
    ("LQD", "iShares iBoxx $ Investment Grade Corporate Bond ETF", "fixed_income", "ETF—Corporate Bonds", "large", "value", 4.25, None, 0.12),
    ("HYG", "iShares iBoxx $ High Yield Corporate Bond ETF", "fixed_income", "ETF—High Yield Bonds", "large", "value", 5.55, None, 0.25),
    ("JNK", "SPDR Bloomberg High Yield Bond ETF", "fixed_income", "ETF—High Yield Bonds", "large", "value", 5.85, None, 0.28),
    ("TIP", "iShares TIPS Bond ETF", "fixed_income", "ETF—TIPS", "large", "value", 3.95, None, 0.05),
    ("MUB", "iShares National Muni Bond ETF", "fixed_income", "ETF—Municipal Bonds", "large", "value", 2.85, None, 0.05),
    ("BNDX", "Vanguard Total International Bond ETF", "fixed_income", "ETF—International Bonds", "large", "value", 3.15, None, 0.05),
    ("EMB", "iShares JP Morgan USD Emerging Markets Bond ETF", "fixed_income", "ETF—Emerging Market Bonds", "large", "value", 5.05, None, 0.22),
    ("SGOV", "iShares 0-3 Month Treasury Bond ETF", "fixed_income", "ETF—Treasury", "large", "value", 5.15, None, 0.0),
    ("BIL", "SPDR Bloomberg 1-3 Month T-Bill ETF", "fixed_income", "ETF—Treasury", "large", "value", 5.12, None, 0.0),
    ("MINT", "PIMCO Enhanced Short Maturity Active ETF", "fixed_income", "ETF—Short-Term", "large", "value", 4.85, None, 0.02),
    # ── Commodity & Alternative ETFs ──
    ("GLD", "SPDR Gold Shares", "commodities", "ETF—Gold", "large", "hybrid", 0.0, None, 0.15),
    ("IAU", "iShares Gold Trust", "commodities", "ETF—Gold", "large", "hybrid", 0.0, None, 0.15),
    ("SLV", "iShares Silver Trust", "commodities", "ETF—Silver", "mid", "hybrid", 0.0, None, 0.35),
    ("USO", "United States Oil Fund", "commodities", "ETF—Oil", "mid", "hybrid", 0.0, None, 0.85),
    ("DBC", "Invesco DB Commodity Index Tracking Fund", "commodities", "ETF—Commodities", "mid", "hybrid", 0.0, None, 0.55),
    ("PDBC", "Invesco Optimum Yield Diversified Commodity Strategy No K-1 ETF", "commodities", "ETF—Commodities", "mid", "hybrid", 2.15, None, 0.52),
    ("GLDM", "SPDR Gold MiniShares Trust", "commodities", "ETF—Gold", "large", "hybrid", 0.0, None, 0.15),
    # ── Target Date & Balanced ETFs ──
    ("AOA", "iShares Core Aggressive Allocation ETF", "diversified", "ETF—Allocation", "large", "hybrid", 1.85, None, 0.85),
    ("AOM", "iShares Core Moderate Allocation ETF", "diversified", "ETF—Allocation", "large", "hybrid", 2.55, None, 0.52),
    ("AOR", "iShares Core Growth Allocation ETF", "diversified", "ETF—Allocation", "large", "hybrid", 2.15, None, 0.72),
    # ── Buffered / Defined Outcome ETFs ──
    ("BJUN", "Innovator U.S. Equity Buffer ETF – June", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BJUL", "Innovator U.S. Equity Buffer ETF – July", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BAUG", "Innovator U.S. Equity Buffer ETF – August", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BSEP", "Innovator U.S. Equity Buffer ETF – September", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BOCT", "Innovator U.S. Equity Buffer ETF – October", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BNOV", "Innovator U.S. Equity Buffer ETF – November", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BDEC", "Innovator U.S. Equity Buffer ETF – December", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BJAN", "Innovator U.S. Equity Buffer ETF – January", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BFEB", "Innovator U.S. Equity Buffer ETF – February", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BMAR", "Innovator U.S. Equity Buffer ETF – March", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BAPR", "Innovator U.S. Equity Buffer ETF – April", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("BMAY", "Innovator U.S. Equity Buffer ETF – May", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.65),
    ("PJUN", "Innovator U.S. Equity Power Buffer ETF – June", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PJUL", "Innovator U.S. Equity Power Buffer ETF – July", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PAUG", "Innovator U.S. Equity Power Buffer ETF – August", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PSEP", "Innovator U.S. Equity Power Buffer ETF – September", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("POCT", "Innovator U.S. Equity Power Buffer ETF – October", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PNOV", "Innovator U.S. Equity Power Buffer ETF – November", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PDEC", "Innovator U.S. Equity Power Buffer ETF – December", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PJAN", "Innovator U.S. Equity Power Buffer ETF – January", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PFEB", "Innovator U.S. Equity Power Buffer ETF – February", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PMAR", "Innovator U.S. Equity Power Buffer ETF – March", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PAPR", "Innovator U.S. Equity Power Buffer ETF – April", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("PMAY", "Innovator U.S. Equity Power Buffer ETF – May", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("UJUN", "Innovator U.S. Equity Ultra Buffer ETF – June", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UJUL", "Innovator U.S. Equity Ultra Buffer ETF – July", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UAUG", "Innovator U.S. Equity Ultra Buffer ETF – August", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("USEP", "Innovator U.S. Equity Ultra Buffer ETF – September", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UOCT", "Innovator U.S. Equity Ultra Buffer ETF – October", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UNOV", "Innovator U.S. Equity Ultra Buffer ETF – November", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UDEC", "Innovator U.S. Equity Ultra Buffer ETF – December", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UJAN", "Innovator U.S. Equity Ultra Buffer ETF – January", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UFEB", "Innovator U.S. Equity Ultra Buffer ETF – February", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UMAR", "Innovator U.S. Equity Ultra Buffer ETF – March", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UAPR", "Innovator U.S. Equity Ultra Buffer ETF – April", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    ("UMAY", "Innovator U.S. Equity Ultra Buffer ETF – May", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.45),
    # Calamos / First Trust / Allianz buffered
    ("CPSM", "Calamos S&P 500 Structured Alt Protection ETF", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("CPST", "Calamos S&P 500 Structured Alt Protection ETF – 10-15", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("CPSD", "Calamos S&P 500 Structured Alt Protection ETF – 15-20", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    ("CPSA", "Calamos S&P 500 Structured Alt Protection ETF – 20-25", "diversified", "ETF—Buffered", "large", "hybrid", 0.0, None, 0.55),
    # First Trust defined outcome
    ("FJP", "First Trust Japan AlphaDEX Fund", "diversified", "ETF—Japan", "large", "hybrid", 1.85, None, 0.78),
    # Schwab / iShares buffered-style
    ("KJUN", "Innovator U.S. Small Cap Power Buffer ETF – June", "diversified", "ETF—Buffered Small Cap", "small", "hybrid", 0.0, None, 0.55),
    ("KJUL", "Innovator U.S. Small Cap Power Buffer ETF – July", "diversified", "ETF—Buffered Small Cap", "small", "hybrid", 0.0, None, 0.55),
    ("NJUN", "Innovator Growth-100 Power Buffer ETF – June", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NJUL", "Innovator Growth-100 Power Buffer ETF – July", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NAUG", "Innovator Growth-100 Power Buffer ETF – August", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NSEP", "Innovator Growth-100 Power Buffer ETF – September", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NOCT", "Innovator Growth-100 Power Buffer ETF – October", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NNOV", "Innovator Growth-100 Power Buffer ETF – November", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NDEC", "Innovator Growth-100 Power Buffer ETF – December", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NJAN", "Innovator Growth-100 Power Buffer ETF – January", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NFEB", "Innovator Growth-100 Power Buffer ETF – February", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NMAR", "Innovator Growth-100 Power Buffer ETF – March", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NAPR", "Innovator Growth-100 Power Buffer ETF – April", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    ("NMAY", "Innovator Growth-100 Power Buffer ETF – May", "technology", "ETF—Buffered Nasdaq", "large", "growth", 0.0, None, 0.55),
    # ── Thematic / Specialty ETFs ──
    ("SPCX", "SPAC and New Issue ETF", "diversified", "ETF—SPAC/New Issue", "small", "growth", 0.0, None, 1.35),
    ("DDTZ", "DXYZ Technology ETF", "technology", "ETF—Technology", "mid", "growth", 0.0, None, 1.55),
    ("BITB", "Bitwise Bitcoin ETF", "diversified", "ETF—Crypto", "mid", "growth", 0.0, None, 2.15),
    ("IBIT", "iShares Bitcoin Trust ETF", "diversified", "ETF—Crypto", "mid", "growth", 0.0, None, 2.15),
    ("FBTC", "Fidelity Wise Origin Bitcoin Fund", "diversified", "ETF—Crypto", "mid", "growth", 0.0, None, 2.15),
    ("GBTC", "Grayscale Bitcoin Trust ETF", "diversified", "ETF—Crypto", "mid", "growth", 0.0, None, 2.15),
    ("ETHE", "Grayscale Ethereum Trust ETF", "diversified", "ETF—Crypto", "mid", "growth", 0.0, None, 2.45),
    ("BITO", "ProShares Bitcoin Strategy ETF", "diversified", "ETF—Crypto", "mid", "growth", 0.0, None, 2.05),
    ("HACK", "ETFMG Prime Cyber Security ETF", "technology", "ETF—Cybersecurity", "mid", "growth", 0.15, None, 1.08),
    ("CIBR", "First Trust NASDAQ Cybersecurity ETF", "technology", "ETF—Cybersecurity", "large", "growth", 0.12, None, 1.05),
    ("ROBO", "ROBO Global Robotics and Automation Index ETF", "technology", "ETF—Robotics/AI", "mid", "growth", 0.05, None, 1.15),
    ("BOTZ", "Global X Robotics & Artificial Intelligence ETF", "technology", "ETF—Robotics/AI", "mid", "growth", 0.15, None, 1.18),
    ("AIQ", "Global X Artificial Intelligence & Technology ETF", "technology", "ETF—AI", "large", "growth", 0.22, None, 1.12),
    ("WCLD", "WisdomTree Cloud Computing Fund", "technology", "ETF—Cloud Computing", "mid", "growth", 0.0, None, 1.35),
    ("SKYY", "First Trust Cloud Computing ETF", "technology", "ETF—Cloud Computing", "large", "growth", 0.15, None, 1.15),
    ("ICLN", "iShares Global Clean Energy ETF", "utilities", "ETF—Clean Energy", "mid", "growth", 1.15, None, 1.12),
    ("TAN", "Invesco Solar ETF", "utilities", "ETF—Solar", "mid", "growth", 0.35, None, 1.42),
    ("LIT", "Global X Lithium & Battery Tech ETF", "materials", "ETF—Lithium/Battery", "mid", "growth", 0.85, None, 1.25),
    ("DRIV", "Global X Autonomous & Electric Vehicles ETF", "consumer_discretionary", "ETF—EV", "mid", "growth", 0.35, None, 1.15),
    ("BUZZ", "VanEck Social Sentiment ETF", "diversified", "ETF—Thematic", "mid", "growth", 0.65, None, 1.25),
    ("JETS", "U.S. Global Jets ETF", "industrials", "ETF—Airlines", "mid", "hybrid", 0.42, None, 1.35),
    ("BLOK", "Amplify Transformational Data Sharing ETF", "technology", "ETF—Blockchain", "mid", "growth", 0.85, None, 1.42),
    # ── Factor / Smart Beta ETFs ──
    ("MTUM", "iShares MSCI USA Momentum Factor ETF", "diversified", "ETF—Momentum", "large", "growth", 0.65, None, 1.05),
    ("QUAL", "iShares MSCI USA Quality Factor ETF", "diversified", "ETF—Quality", "large", "hybrid", 1.35, None, 0.95),
    ("USMV", "iShares MSCI USA Min Vol Factor ETF", "diversified", "ETF—Low Volatility", "large", "hybrid", 1.75, None, 0.72),
    ("VLUE", "iShares MSCI USA Value Factor ETF", "diversified", "ETF—Value Factor", "large", "value", 2.15, None, 0.95),
    ("SIZE", "iShares MSCI USA Size Factor ETF", "diversified", "ETF—Size Factor", "mid", "hybrid", 1.45, None, 1.05),
    # ── Leveraged / Inverse ETFs ──
    ("TQQQ", "ProShares UltraPro QQQ", "technology", "ETF—3x Leveraged", "large", "growth", 0.0, None, 3.3),
    ("SQQQ", "ProShares UltraPro Short QQQ", "technology", "ETF—3x Inverse", "large", "hybrid", 0.0, None, -3.3),
    ("SPXL", "Direxion Daily S&P 500 Bull 3X Shares", "diversified", "ETF—3x Leveraged", "large", "growth", 0.0, None, 3.0),
    ("SPXS", "Direxion Daily S&P 500 Bear 3X Shares", "diversified", "ETF—3x Inverse", "large", "hybrid", 0.0, None, -3.0),
    ("UPRO", "ProShares UltraPro S&P500", "diversified", "ETF—3x Leveraged", "large", "growth", 0.0, None, 3.0),
    ("SSO", "ProShares Ultra S&P500", "diversified", "ETF—2x Leveraged", "large", "growth", 0.0, None, 2.0),
    ("SH", "ProShares Short S&P500", "diversified", "ETF—1x Inverse", "large", "hybrid", 0.0, None, -1.0),
    ("PSQ", "ProShares Short QQQ", "technology", "ETF—1x Inverse", "large", "hybrid", 0.0, None, -1.0),
    ("SOXL", "Direxion Daily Semiconductor Bull 3X Shares", "technology", "ETF—3x Leveraged Semis", "large", "growth", 0.0, None, 4.3),
    ("SOXS", "Direxion Daily Semiconductor Bear 3X Shares", "technology", "ETF—3x Inverse Semis", "large", "hybrid", 0.0, None, -4.3),
    # ── Money Market / Cash Equivalents ──
    ("SPAXX", "Fidelity Government Money Market Fund", "fixed_income", "Money Market", "large", "value", 4.85, None, 0.0),
    ("SWVXX", "Schwab Value Advantage Money Fund", "fixed_income", "Money Market", "large", "value", 4.82, None, 0.0),
    ("VMFXX", "Vanguard Federal Money Market Fund", "fixed_income", "Money Market", "large", "value", 4.78, None, 0.0),
]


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
