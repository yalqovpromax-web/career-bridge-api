import base64
import hashlib
import hmac
import os
import time
from typing import Optional

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from database import get_db
from models import User

TOKEN_SECRET = os.getenv(
    "CAREER_BRIDGE_SECRET_KEY",
    "local-development-key-change-before-deployment",
).encode("utf-8")
TOKEN_LIFETIME_SECONDS = 60 * 60 * 24


def create_access_token(user_id: int) -> str:
    expires_at = int(time.time()) + TOKEN_LIFETIME_SECONDS
    payload = base64.urlsafe_b64encode(f"{user_id}:{expires_at}".encode()).decode().rstrip("=")
    signature = hmac.new(TOKEN_SECRET, payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{signature}"


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Kirish talab qilinadi",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not authorization or not authorization.startswith("Bearer "):
        raise unauthorized

    try:
        payload, provided_signature = authorization[7:].split(".", 1)
        expected_signature = hmac.new(
            TOKEN_SECRET, payload.encode(), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(provided_signature, expected_signature):
            raise unauthorized
        padded_payload = payload + "=" * (-len(payload) % 4)
        user_id_text, expires_at_text = base64.urlsafe_b64decode(
            padded_payload.encode()
        ).decode().split(":", 1)
        user_id = int(user_id_text)
        if int(expires_at_text) <= int(time.time()):
            raise unauthorized
    except (ValueError, UnicodeDecodeError):
        raise unauthorized from None

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise unauthorized
    return user
