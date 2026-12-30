import uuid
from datetime import datetime

from sqlalchemy import String, DateTime, ForeignKey, Numeric
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Holding(Base):
    __tablename__ = "holdings"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    account_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("accounts.id"))
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), index=True)
    ticker: Mapped[str] = mapped_column(String, nullable=False, index=True)
    quantity: Mapped[float] = mapped_column(Numeric(14, 6), default=0)
    avg_cost_basis: Mapped[float] = mapped_column(Numeric(14, 4), default=0)
    current_price: Mapped[float] = mapped_column(Numeric(14, 4), default=0)
    market_value: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    unrealized_gain: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    unrealized_gain_pct: Mapped[float] = mapped_column(Numeric(8, 4), default=0)
    style: Mapped[str] = mapped_column(String, nullable=True)  # growth / value / hybrid
    market_cap: Mapped[str] = mapped_column(String, nullable=True)  # large / mid / small
    sector: Mapped[str] = mapped_column(String, nullable=True)  # GICS sector
    last_synced_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    account: Mapped["Account"] = relationship(back_populates="holdings")
    user: Mapped["User"] = relationship(back_populates="holdings")
    tax_lots: Mapped[list["TaxLot"]] = relationship(back_populates="holding")
