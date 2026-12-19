"""Authentication, password hashing, HMAC-SHA256 JWT tokens, and RBAC helpers.
Uses Python stdlib only (no fragile native C dependencies).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Any

from fastapi import Header, HTTPException

JWT_SECRET = os.environ.get("PARTBRIDGE_JWT_SECRET", "partbridge-dev-secret-change-in-prod-2026")
TOKEN_TTL_SECONDS = int(os.environ.get("PARTBRIDGE_TOKEN_TTL", str(60 * 60 * 24)))  # 24h


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    if not stored_hash or "$" not in stored_hash:
        return False
    salt, expected_hex = stored_hash.split("$", 1)
    candidate = hash_password(password, salt=salt).split("$", 1)[1]
    return hmac.compare_digest(candidate, expected_hex)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    pad = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + pad)


def create_access_token(payload: dict[str, Any], ttl_seconds: int = TOKEN_TTL_SECONDS) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    body = {**payload, "iat": int(time.time()), "exp": int(time.time()) + ttl_seconds}
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    b_b64 = _b64url_encode(json.dumps(body, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{b_b64}".encode("ascii")
    sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{b_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict[str, Any]:
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=401, detail="Malformed authentication token")
    h_b64, b_b64, sig_b64 = parts
    signing_input = f"{h_b64}.{b_b64}".encode("ascii")
    expected_sig = _b64url_encode(hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest())
    if not hmac.compare_digest(sig_b64, expected_sig):
        raise HTTPException(status_code=401, detail="Invalid token signature")
    payload = json.loads(_b64url_decode(b_b64).decode("utf-8"))
    if payload.get("exp", 0) < int(time.time()):
        raise HTTPException(status_code=401, detail="Authentication token expired")
    return payload


def get_optional_user(authorization: str | None = Header(default=None)) -> dict[str, Any] | None:
    if not authorization:
        return None
    if not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return None
    try:
        return decode_access_token(token)
    except HTTPException:
        return None


def require_user(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Bearer authentication token required")
    token = authorization.split(" ", 1)[1].strip()
    return decode_access_token(token)


def require_roles(user: dict[str, Any] | None, allowed_roles: tuple[str, ...]) -> None:
    if user is None:
        return
    if user.get("role") not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail=f"Forbidden: role '{user.get('role')}' is not authorized for this action",
        )


def is_auth_enforced() -> bool:
    val = os.environ.get("PARTBRIDGE_ENFORCE_AUTH", "").strip().lower()
    return val in ("1", "true", "yes", "on")


def enforce_roles_if_enabled(
    user: dict[str, Any] | None,
    allowed_roles: tuple[str, ...],
) -> None:
    """Enforce Bearer JWT + role check strictly when PARTBRIDGE_ENFORCE_AUTH=true."""
    if not is_auth_enforced():
        return
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required (PARTBRIDGE_ENFORCE_AUTH=true)",
        )
    require_roles(user, allowed_roles)
