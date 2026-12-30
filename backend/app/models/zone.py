import uuid
from datetime import datetime

from sqlalchemy import String, DateTime, Numeric
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Zone(Base):
    __tablename__ = "zones"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ticker: Mapped[str] = mapped_column(String, nullable=False, index=True)
    zone_type: Mapped[str] = mapped_column(String, nullable=False)  # support, resistance
    price_low: Mapped[float] = mapped_column(Numeric(14, 4), nullable=False)
    price_high: Mapped[float] = mapped_column(Numeric(14, 4), nullable=False)
    strength: Mapped[int] = mapped_column(default=1)  # number of touches
    timeframe: Mapped[str] = mapped_column(String, default="daily")  # daily, weekly
    source: Mapped[str] = mapped_column(String, default="calculated")  # calculated, manual
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, default=dict)
    last_tested_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
