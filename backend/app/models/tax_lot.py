import uuid
from datetime import datetime, date

from sqlalchemy import String, DateTime, Date, ForeignKey, Numeric, Boolean
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class TaxLot(Base):
    __tablename__ = "tax_lots"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    holding_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("holdings.id"))
    account_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("accounts.id"))
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), index=True)
    ticker: Mapped[str] = mapped_column(String, nullable=False, index=True)
    quantity: Mapped[float] = mapped_column(Numeric(14, 6), default=0)
    cost_basis_per_share: Mapped[float] = mapped_column(Numeric(14, 4), default=0)
    total_cost_basis: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    acquired_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_long_term: Mapped[bool] = mapped_column(Boolean, default=False)
    days_until_long_term: Mapped[int | None] = mapped_column(nullable=True)
    unrealized_gain: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    unrealized_gain_pct: Mapped[float] = mapped_column(Numeric(8, 4), default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    holding: Mapped["Holding"] = relationship(back_populates="tax_lots")
