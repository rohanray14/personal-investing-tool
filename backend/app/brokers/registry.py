from app.brokers.base import BrokerAdapter
from app.brokers.schwab import SchwabAdapter


def get_broker_adapter(broker: str, access_token: str) -> BrokerAdapter:
    adapters = {
        "schwab": SchwabAdapter,
    }
    adapter_cls = adapters.get(broker)
    if not adapter_cls:
        raise ValueError(f"Unsupported broker: {broker}")
    return adapter_cls(access_token)
