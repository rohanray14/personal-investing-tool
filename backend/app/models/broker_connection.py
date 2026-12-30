import uuid
from datetime import datetime

from sqlalchemy import String, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class BrokerConnection(Base):
    __tablename__ = "broker_connections"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    broker: Mapped[str] = mapped_column(String, nullable=False)  # schwab, ibkr, alpaca, snaptrade
    access_token: Mapped[str] = mapped_column(String, nullable=False)  # encrypted
    refresh_token: Mapped[str] = mapped_column(String, nullable=True)  # encrypted
    token_expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    refresh_expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    status: Mapped[str] = mapped_column(String, default="active")  # active / expired / revoked
    broker_user_id: Mapped[str] = mapped_column(String, nullable=True)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user: Mapped["User"] = relationship(back_populates="broker_connections")
    accounts: Mapped[list["Account"]] = relationship(back_populates="broker_connection")
