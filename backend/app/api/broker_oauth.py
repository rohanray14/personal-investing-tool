"""Schwab OAuth connect/callback endpoints."""

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.auth import get_current_user
from app.core.security import encrypt_token
from app.models.user import User
from app.models.broker_connection import BrokerConnection

router = APIRouter()

SCHWAB_AUTH_URL = "https://api.schwabapi.com/v1/oauth/authorize"
SCHWAB_TOKEN_URL = "https://api.schwabapi.com/v1/oauth/token"


@router.get("/schwab/connect")
async def schwab_connect(user: User = Depends(get_current_user)):
    """Redirect user to Schwab OAuth login."""
    params = {
        "client_id": settings.schwab_client_id,
        "redirect_uri": settings.schwab_redirect_uri,
        "response_type": "code",
        "scope": "api",
    }
    url = f"{SCHWAB_AUTH_URL}?" + "&".join(f"{k}={v}" for k, v in params.items())
    return {"redirect_url": url}


@router.get("/schwab/callback")
async def schwab_callback(
    code: str = Query(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Exchange authorization code for tokens."""
    async with httpx.AsyncClient() as client:
        resp = await client.post(
            SCHWAB_TOKEN_URL,
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": settings.schwab_redirect_uri,
                "client_id": settings.schwab_client_id,
                "client_secret": settings.schwab_client_secret,
            },
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to exchange authorization code")

        token_data = resp.json()

    # Check for existing connection
    result = await db.execute(
        select(BrokerConnection).where(
            BrokerConnection.user_id == user.id,
            BrokerConnection.broker == "schwab",
        )
    )
    existing = result.scalar_one_or_none()

    if existing:
        existing.access_token = encrypt_token(token_data["access_token"])
        existing.refresh_token = encrypt_token(token_data.get("refresh_token", ""))
        existing.status = "active"
        conn = existing
    else:
        conn = BrokerConnection(
            user_id=user.id,
            broker="schwab",
            access_token=encrypt_token(token_data["access_token"]),
            refresh_token=encrypt_token(token_data.get("refresh_token", "")),
            status="active",
        )
        db.add(conn)

    await db.commit()
    await db.refresh(conn)

    return {"status": "connected", "broker": "schwab", "connection_id": str(conn.id)}


@router.get("/connections")
async def list_connections(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(BrokerConnection).where(BrokerConnection.user_id == user.id)
    )
    connections = result.scalars().all()

    # Determine can_trade per connection from its accounts
    from app.models.account import Account
    acct_result = await db.execute(
        select(Account.broker_connection_id, Account.can_trade).where(
            Account.user_id == user.id
        )
    )
    acct_rows = acct_result.all()
    conn_can_trade: dict[str, bool] = {}
    for conn_id, can_trade in acct_rows:
        cid = str(conn_id)
        if cid not in conn_can_trade:
            conn_can_trade[cid] = can_trade
        elif can_trade:
            conn_can_trade[cid] = True

    return [
        {
            "id": str(c.id),
            "broker": c.broker,
            "status": c.status,
            "can_trade": conn_can_trade.get(str(c.id), True),
            "created_at": c.created_at.isoformat(),
        }
        for c in connections
    ]


@router.delete("/connections/{connection_id}")
async def disconnect_broker(
    connection_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(BrokerConnection).where(
            BrokerConnection.id == connection_id,
            BrokerConnection.user_id == user.id,
        )
    )
    conn = result.scalar_one_or_none()
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    conn.status = "revoked"
    await db.commit()
    return {"status": "disconnected"}
