"""SnapTrade connect/callback endpoints."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.auth import get_current_user
from app.core.security import encrypt_token
from app.models.user import User
from app.models.broker_connection import BrokerConnection
from app.brokers.snaptrade import get_snaptrade_client
from app.services.account_sync import sync_connection

router = APIRouter()


class BrokerageAuthRequest(BaseModel):
    brokerage: str | None = None  # e.g. "SCHWAB", "FIDELITY", "VANGUARD"


@router.get("/supported-brokerages")
async def list_supported_brokerages():
    """List all brokerages supported via SnapTrade."""
    client = get_snaptrade_client()
    response = client.reference_data.list_all_brokerages()

    brokerages = []
    for b in response.body:
        brokerages.append({
            "id": b.get("id"),
            "name": b.get("name"),
            "slug": b.get("slug"),
            "enabled": b.get("enabled", False),
            "maintenance_mode": b.get("maintenance_mode", False),
            "allows_trading": b.get("allows_trading", False),
        })

    # Sort by name, enabled first
    brokerages.sort(key=lambda x: (not x["enabled"], x["name"]))
    return brokerages


@router.post("/connect")
async def snaptrade_connect(
    req: BrokerageAuthRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate a SnapTrade connect URL for the user."""
    client = get_snaptrade_client()

    # Check if user already has a SnapTrade registration
    result = await db.execute(
        select(BrokerConnection).where(
            BrokerConnection.user_id == user.id,
            BrokerConnection.broker == "snaptrade",
        )
    )
    existing = result.scalar_one_or_none()

    if existing and existing.broker_user_id:
        snaptrade_user_id = existing.broker_user_id
        user_secret = existing.metadata_.get("user_secret", "")
    else:
        # Register user with SnapTrade
        snap_user_id = str(user.id)
        try:
            reg_response = client.authentication.register_snap_trade_user(
                user_id=snap_user_id,
            )
            snaptrade_user_id = reg_response.body["userId"]
            user_secret = reg_response.body["userSecret"]
        except Exception as e:
            # User might already be registered
            if "already registered" in str(e).lower():
                snaptrade_user_id = snap_user_id
                # Need to reset the user secret
                secret_resp = client.authentication.reset_snap_trade_user_secret(
                    user_id=snap_user_id,
                    user_secret="",  # Will generate a new one
                )
                user_secret = secret_resp.body["userSecret"]
            else:
                raise HTTPException(status_code=400, detail=f"Failed to register with SnapTrade: {str(e)}")

        # Save or update the connection
        if existing:
            existing.broker_user_id = snaptrade_user_id
            existing.access_token = encrypt_token(user_secret)
            existing.metadata_ = {"user_secret": user_secret}
            existing.status = "pending"
        else:
            conn = BrokerConnection(
                user_id=user.id,
                broker="snaptrade",
                access_token=encrypt_token(user_secret),
                broker_user_id=snaptrade_user_id,
                metadata_={"user_secret": user_secret},
                status="pending",
            )
            db.add(conn)

        await db.commit()

    # Generate the redirect URL
    connect_params = {
        "user_id": snaptrade_user_id,
        "user_secret": user_secret,
        "custom_redirect": "http://localhost:3000/settings?snaptrade=connected",
    }

    if req.brokerage:
        connect_params["broker"] = req.brokerage

    link_response = client.authentication.login_snap_trade_user(**connect_params)

    redirect_url = link_response.body.get("redirectURI") or link_response.body.get("loginLink")

    return {"redirect_url": redirect_url}


@router.post("/callback")
async def snaptrade_callback(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark the SnapTrade connection as active after user completes the flow."""
    result = await db.execute(
        select(BrokerConnection).where(
            BrokerConnection.user_id == user.id,
            BrokerConnection.broker == "snaptrade",
        )
    )
    conn = result.scalar_one_or_none()
    if not conn:
        raise HTTPException(status_code=404, detail="No SnapTrade connection found")

    conn.status = "active"
    await db.commit()

    # Auto-sync accounts and positions after connecting
    sync_result = await sync_connection(conn, db)

    return {
        "status": "connected",
        "broker": "snaptrade",
        "connection_id": str(conn.id),
        "sync": sync_result,
    }


@router.get("/accounts")
async def snaptrade_accounts(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List accounts connected via SnapTrade."""
    result = await db.execute(
        select(BrokerConnection).where(
            BrokerConnection.user_id == user.id,
            BrokerConnection.broker == "snaptrade",
            BrokerConnection.status == "active",
        )
    )
    conn = result.scalar_one_or_none()
    if not conn:
        return []

    client = get_snaptrade_client()
    user_secret = conn.metadata_.get("user_secret", "")

    response = client.account_information.list_user_accounts(
        user_id=conn.broker_user_id,
        user_secret=user_secret,
    )

    accounts = []
    for acct in response.body:
        accounts.append({
            "id": acct["id"],
            "brokerage": acct.get("brokerage_authorization", {}).get("brokerage", {}).get("name", "Unknown"),
            "name": acct.get("name", ""),
            "type": acct.get("type", "unknown"),
            "number": acct.get("number", ""),
        })

    return accounts


@router.delete("/disconnect")
async def snaptrade_disconnect(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Disconnect SnapTrade and delete the user registration."""
    result = await db.execute(
        select(BrokerConnection).where(
            BrokerConnection.user_id == user.id,
            BrokerConnection.broker == "snaptrade",
        )
    )
    conn = result.scalar_one_or_none()
    if not conn:
        raise HTTPException(status_code=404, detail="No SnapTrade connection found")

    # Delete from SnapTrade
    try:
        client = get_snaptrade_client()
        client.authentication.delete_snap_trade_user(user_id=conn.broker_user_id)
    except Exception:
        pass  # Best effort cleanup

    conn.status = "revoked"
    await db.commit()

    return {"status": "disconnected"}
