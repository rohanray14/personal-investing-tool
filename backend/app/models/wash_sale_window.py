import uuid
from datetime import datetime, date

from sqlalchemy import String, Boolean, DateTime, Date, ForeignKey, Numeric
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class WashSaleWindow(Base):
    __tablename__ = "wash_sale_windows"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), index=True)
    ticker: Mapped[str] = mapped_column(String, nullable=False, index=True)
    sold_date: Mapped[date] = mapped_column(Date, nullable=False)
    loss_amount: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False)
    window_start: Mapped[date] = mapped_column(Date, nullable=False)  # sold_date - 30 days
    window_end: Mapped[date] = mapped_column(Date, nullable=False)  # sold_date + 30 days
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
