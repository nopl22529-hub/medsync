from datetime import datetime, timedelta

from jose import JWTError, jwt
from passlib.context import CryptContext

from .config import settings

# pbkdf2_sha256 avoids the passlib/bcrypt version incompatibility and needs
# no native build; still a salted, iterated KDF. Swap to bcrypt in production
# by pinning bcrypt==4.0.1 if desired.
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")
ALGO = "HS256"


def hash_password(p: str) -> str:
    return pwd_context.hash(p)


def verify_password(p: str, hashed: str) -> bool:
    return pwd_context.verify(p, hashed)


def create_token(subject: str, kind: str, expires: timedelta) -> str:
    payload = {"sub": subject, "type": kind, "exp": datetime.utcnow() + expires}
    return jwt.encode(payload, settings.secret_key, algorithm=ALGO)


def access_token(user_id: int) -> str:
    return create_token(str(user_id), "access", timedelta(minutes=settings.access_token_expire_minutes))


def refresh_token(user_id: int) -> str:
    return create_token(str(user_id), "refresh", timedelta(days=settings.refresh_token_expire_days))


def decode_token(token: str, kind: str) -> int | None:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGO])
    except JWTError:
        return None
    if payload.get("type") != kind:
        return None
    try:
        return int(payload["sub"])
    except (KeyError, ValueError, TypeError):
        return None
