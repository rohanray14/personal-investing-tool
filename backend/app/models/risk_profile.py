import uuid
from datetime import datetime

from sqlalchemy import String, Integer, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class RiskProfile(Base):
    __tablename__ = "risk_profiles"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), unique=True)
    investment_horizon: Mapped[str] = mapped_column(String, nullable=False)  # short, medium, long
    risk_tolerance: Mapped[str] = mapped_column(String, nullable=False)  # conservative, moderate, aggressive
    income_stability: Mapped[str] = mapped_column(String, nullable=False)  # stable, variable, retired
    loss_reaction: Mapped[str] = mapped_column(String, nullable=False)  # sell, hold, buy_more
    experience_level: Mapped[str] = mapped_column(String, nullable=False)  # beginner, intermediate, advanced
    computed_score: Mapped[int] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user: Mapped["User"] = relationship(back_populates="risk_profile")
