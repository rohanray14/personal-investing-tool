from app.brokers.base import BrokerAdapter
from app.brokers.schwab import SchwabAdapter
from app.brokers.snaptrade import SnapTradeAdapter


def get_broker_adapter(broker: str, access_token: str, **kwargs) -> BrokerAdapter:
    if broker == "schwab":
        return SchwabAdapter(access_token)
    elif broker == "snaptrade":
        # For SnapTrade, access_token = user_secret, kwargs has user_id
        user_id = kwargs.get("user_id", "")
        return SnapTradeAdapter(user_id=user_id, user_secret=access_token)
    else:
        raise ValueError(f"Unsupported broker: {broker}")
