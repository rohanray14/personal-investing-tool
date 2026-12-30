import base64

from cryptography.fernet import Fernet

from app.core.config import settings


def _get_fernet() -> Fernet:
    key = settings.encryption_key.encode()
    # Pad or hash to 32 bytes, then base64 encode for Fernet
    key = base64.urlsafe_b64encode(key.ljust(32)[:32])
    return Fernet(key)


def encrypt_token(token: str) -> str:
    f = _get_fernet()
    return f.encrypt(token.encode()).decode()


def decrypt_token(encrypted_token: str) -> str:
    f = _get_fernet()
    return f.decrypt(encrypted_token.encode()).decode()
