import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Numeric
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class TargetAllocation(Base):
    __tablename__ = "target_allocations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), unique=True)
    style_growth: Mapped[float] = mapped_column(Numeric(5, 4), default=0)
    style_value: Mapped[float] = mapped_column(Numeric(5, 4), default=0)
    style_hybrid: Mapped[float] = mapped_column(Numeric(5, 4), default=0)
    cap_large: Mapped[float] = mapped_column(Numeric(5, 4), default=0)
    cap_mid: Mapped[float] = mapped_column(Numeric(5, 4), default=0)
    cap_small: Mapped[float] = mapped_column(Numeric(5, 4), default=0)
    sectors: Mapped[dict] = mapped_column(JSONB, default=dict)  # {"tech": 0.25, "health": 0.20, ...}
    is_custom: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user: Mapped["User"] = relationship(back_populates="target_allocation")
