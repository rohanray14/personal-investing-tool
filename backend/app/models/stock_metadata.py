import uuid
from datetime import datetime

from sqlalchemy import String, DateTime, Numeric
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class StockMetadata(Base):
    __tablename__ = "stock_metadata"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ticker: Mapped[str] = mapped_column(String, unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    sector: Mapped[str] = mapped_column(String, nullable=True)  # GICS sector
    industry: Mapped[str] = mapped_column(String, nullable=True)
    market_cap_category: Mapped[str] = mapped_column(String, nullable=True)  # large, mid, small
    market_cap_value: Mapped[float] = mapped_column(Numeric(18, 2), nullable=True)
    style: Mapped[str] = mapped_column(String, nullable=True)  # growth, value, hybrid
    dividend_yield: Mapped[float] = mapped_column(Numeric(8, 4), nullable=True)
    pe_ratio: Mapped[float] = mapped_column(Numeric(10, 2), nullable=True)
    beta: Mapped[float] = mapped_column(Numeric(6, 3), nullable=True)
    fundamentals: Mapped[dict] = mapped_column(JSONB, default=dict)
    last_refreshed_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
