import uuid
from datetime import datetime

from sqlalchemy import String, DateTime, ForeignKey, Numeric
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    account_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("accounts.id"))
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), index=True)
    broker_order_id: Mapped[str] = mapped_column(String, nullable=True)
    ticker: Mapped[str] = mapped_column(String, nullable=False, index=True)
    side: Mapped[str] = mapped_column(String, nullable=False)  # buy, sell
    order_type: Mapped[str] = mapped_column(String, nullable=False)  # market, limit, stop, stop_limit
    quantity: Mapped[float] = mapped_column(Numeric(14, 6), nullable=False)
    limit_price: Mapped[float] = mapped_column(Numeric(14, 4), nullable=True)
    stop_price: Mapped[float] = mapped_column(Numeric(14, 4), nullable=True)
    filled_quantity: Mapped[float] = mapped_column(Numeric(14, 6), default=0)
    filled_price: Mapped[float] = mapped_column(Numeric(14, 4), nullable=True)
    status: Mapped[str] = mapped_column(String, default="pending")  # pending, submitted, filled, partial, cancelled, rejected
    automation_level: Mapped[str] = mapped_column(String, default="manual")  # manual, suggested, auto
    raw_data: Mapped[dict] = mapped_column(JSONB, default=dict)
    submitted_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    filled_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    account: Mapped["Account"] = relationship(back_populates="orders")
