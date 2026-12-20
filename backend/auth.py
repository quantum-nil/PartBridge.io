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
REFRESH_TTL_SECONDS = int(os.environ.get("PARTBRIDGE_REFRESH_TTL", str(60 * 60 * 24 * 14)))  # 14d
_DEFAULT_DEV_SECRET = "partbridge-dev-secret-change-in-prod-2026"


def get_jwt_secret() -> str:
    """Resolve current JWT signing secret from environment (falling back to module default)."""
    return os.environ.get("PARTBRIDGE_JWT_SECRET", JWT_SECRET).strip() or _DEFAULT_DEV_SECRET


def is_jwt_secret_safe() -> bool:
    """Return True when a non-default secret of at least 32 characters is configured."""
    secret = get_jwt_secret()
    return secret != _DEFAULT_DEV_SECRET and len(secret) >= 32


def assert_production_security() -> None:
    """Fail fast if strict auth enforcement is enabled with an unsafe default JWT secret."""
    if is_auth_enforced() and not is_jwt_secret_safe():
        raise RuntimeError(
            "Unsafe configuration: PARTBRIDGE_ENFORCE_AUTH=true requires a custom "
            "PARTBRIDGE_JWT_SECRET of at least 32 characters."
        )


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
    body = {
        **payload,
        "jti": secrets.token_hex(12),
        "iat": int(time.time()),
        "exp": int(time.time()) + ttl_seconds,
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    b_b64 = _b64url_encode(json.dumps(body, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{b_b64}".encode("ascii")
    sig = hmac.new(get_jwt_secret().encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{b_b64}.{_b64url_encode(sig)}"


def hash_refresh_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def ensure_auth_sessions_table(conn: Any) -> None:
    """Ensure the persistent refresh-token & revocation table exists."""
    conn.execute(
        """CREATE TABLE IF NOT EXISTS auth_sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            org_id TEXT,
            role TEXT NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            user_agent TEXT,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            revoked_at INTEGER,
            rotated_from TEXT
        )"""
    )


def issue_refresh_session(
    conn: Any,
    user_id: str,
    role: str,
    org_id: str | None = None,
    user_agent: str = "",
    rotated_from: str | None = None,
) -> dict[str, Any]:
    """Create and persist a hashed refresh token session."""
    ensure_auth_sessions_table(conn)
    raw_token = secrets.token_urlsafe(32)
    session_id = f"ses-{secrets.token_hex(8)}"
    now_ts = int(time.time())
    expires_at = now_ts + REFRESH_TTL_SECONDS
    conn.execute(
        """INSERT INTO auth_sessions
           (id, user_id, org_id, role, token_hash, user_agent, created_at, expires_at, revoked_at, rotated_from)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)""",
        (session_id, user_id, org_id, role, hash_refresh_token(raw_token), user_agent[:240], now_ts, expires_at, rotated_from),
    )
    return {"session_id": session_id, "refresh_token": raw_token, "expires_at": expires_at}


def rotate_refresh_session(conn: Any, raw_token: str, user_agent: str = "") -> dict[str, Any]:
    """Revoke old refresh token and issue a fresh pair (detects reuse/revocation)."""
    ensure_auth_sessions_table(conn)
    now_ts = int(time.time())
    tok_hash = hash_refresh_token(raw_token)
    row = conn.execute(
        "SELECT * FROM auth_sessions WHERE token_hash = ?",
        (tok_hash,),
    ).fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    if row["revoked_at"] is not None:
        # Possible token reuse attack — revoke all active sessions for this user
        conn.execute(
            "UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
            (now_ts, row["user_id"]),
        )
        raise HTTPException(status_code=401, detail="Refresh token was already revoked; sessions terminated")
    if int(row["expires_at"]) < now_ts:
        raise HTTPException(status_code=401, detail="Refresh token expired")

    conn.execute(
        "UPDATE auth_sessions SET revoked_at = ? WHERE id = ?",
        (now_ts, row["id"]),
    )
    new_session = issue_refresh_session(
        conn,
        user_id=row["user_id"],
        role=row["role"],
        org_id=row["org_id"],
        user_agent=user_agent,
        rotated_from=row["id"],
    )
    access_token = create_access_token({
        "sub": row["user_id"],
        "role": row["role"],
        "org_id": row["org_id"],
    })
    return {
        "access_token": access_token,
        "refresh_token": new_session["refresh_token"],
        "session_id": new_session["session_id"],
        "expires_at": new_session["expires_at"],
        "token_type": "bearer",
    }


def revoke_refresh_session(conn: Any, raw_token: str) -> bool:
    ensure_auth_sessions_table(conn)
    cur = conn.execute(
        "UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
        (int(time.time()), hash_refresh_token(raw_token)),
    )
    return bool(cur.rowcount)


def require_tenant_access(user: dict[str, Any] | None, target_org_id: str | None) -> None:
    """Enforce organization-level tenant isolation when auth is enforced."""
    if not is_auth_enforced():
        return
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required for tenant-scoped access")
    if user.get("role") == "admin":
        return
    if target_org_id and user.get("org_id") != target_org_id:
        raise HTTPException(status_code=403, detail="Forbidden: cross-tenant organization access denied")


def decode_access_token(token: str) -> dict[str, Any]:
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=401, detail="Malformed authentication token")
    h_b64, b_b64, sig_b64 = parts
    signing_input = f"{h_b64}.{b_b64}".encode("ascii")
    expected_sig = _b64url_encode(hmac.new(get_jwt_secret().encode("utf-8"), signing_input, hashlib.sha256).digest())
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
