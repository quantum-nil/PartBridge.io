"""Enterprise Security Controls: Granular RBAC, Tenant Isolation, SSRF, Upload & Login Throttling.

Covers 10 enterprise roles (plus backward-compatible aliases for legacy roles)
and 13 fine-grained permissions aligned with OWASP ASVS access-control verification.
"""

from __future__ import annotations

import ipaddress
import re
import time
from collections import defaultdict
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from fastapi import HTTPException

from auth import is_auth_enforced

ALL_PERMISSIONS: tuple[str, ...] = (
    "read",
    "create",
    "update",
    "delete",
    "approve",
    "reject",
    "export",
    "invite",
    "manage_users",
    "manage_integrations",
    "view_financial",
    "manage_inventory",
    "approve_po",
)

ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    "platform_super_admin": frozenset(ALL_PERMISSIONS),
    "org_admin": frozenset({
        "read", "create", "update", "delete", "approve", "reject",
        "export", "invite", "manage_users", "manage_integrations",
        "view_financial", "manage_inventory", "approve_po",
    }),
    "procurement_manager": frozenset({
        "read", "create", "update", "approve", "reject", "export",
        "view_financial", "approve_po",
    }),
    "procurement_executive": frozenset({"read", "create", "update", "export"}),
    "inventory_manager": frozenset({"read", "create", "update", "manage_inventory", "export"}),
    "maintenance_manager": frozenset({"read", "create", "update", "approve", "reject"}),
    "engineer": frozenset({"read", "create"}),
    "supplier_admin": frozenset({"read", "create", "update", "manage_inventory", "invite", "view_financial", "export"}),
    "supplier_user": frozenset({"read", "create", "update"}),
    "auditor": frozenset({"read", "export", "view_financial"}),
    # Backward-compatible aliases for existing PartBridge seeded roles
    "admin": frozenset(ALL_PERMISSIONS),
    "buyer": frozenset({"read", "create", "update", "approve", "reject", "export", "view_financial", "approve_po"}),
    "supplier": frozenset({"read", "create", "update", "manage_inventory", "view_financial"}),
}

_LOGIN_ATTEMPTS: dict[str, list[float]] = defaultdict(list)

ALLOWED_UPLOAD_EXTENSIONS = frozenset({".png", ".jpg", ".jpeg", ".webp", ".pdf", ".csv", ".txt"})
ALLOWED_MIME_PREFIXES = ("image/png", "image/jpeg", "image/webp", "application/pdf", "text/csv", "text/plain")
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB


def has_permission(role: str | None, permission: str) -> bool:
    if not role or permission not in ALL_PERMISSIONS:
        return False
    perms = ROLE_PERMISSIONS.get(role.strip().lower(), frozenset())
    return permission in perms


def require_permission(user: dict[str, Any] | None, permission: str, force: bool = False) -> None:
    """Enforce fine-grained RBAC permission when auth is enforced (or force=True in strict tests)."""
    if not force and not is_auth_enforced():
        return
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    role = user.get("role")
    if not has_permission(role, permission):
        raise HTTPException(
            status_code=403,
            detail=f"Forbidden: role '{role}' lacks permission '{permission}'",
        )


def require_org_scope(
    user: dict[str, Any] | None,
    resource_org_id: str | None,
    secondary_org_id: str | None = None,
    force: bool = False,
) -> None:
    """Prevent cross-tenant IDOR access on tenant-owned resources."""
    if not force and not is_auth_enforced():
        return
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    role = str(user.get("role") or "").lower()
    if role in ("platform_super_admin", "admin"):
        return
    user_org = user.get("org_id")
    allowed = {x for x in (resource_org_id, secondary_org_id) if x}
    if not user_org or (allowed and user_org not in allowed):
        raise HTTPException(status_code=403, detail="Forbidden: cross-tenant resource access denied")


def check_login_throttle(key: str, max_attempts: int = 5, window_seconds: int = 300) -> None:
    """Block brute-force login bursts per IP/account key."""
    now = time.time()
    recent = [t for t in _LOGIN_ATTEMPTS[key] if now - t < window_seconds]
    if len(recent) >= max_attempts:
        _LOGIN_ATTEMPTS[key] = recent
        raise HTTPException(status_code=429, detail="Too many failed login attempts. Try again later.")
    recent.append(now)
    _LOGIN_ATTEMPTS[key] = recent


def reset_login_throttle(key: str | None = None) -> None:
    if key is None:
        _LOGIN_ATTEMPTS.clear()
    else:
        _LOGIN_ATTEMPTS.pop(key, None)


def revoke_all_user_sessions(conn: Any, user_id: str) -> int:
    """Logout from all devices by revoking every active refresh session for a user."""
    from auth import ensure_auth_sessions_table

    ensure_auth_sessions_table(conn)
    cur = conn.execute(
        "UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
        (int(time.time()), user_id),
    )
    return int(cur.rowcount or 0)


def validate_outbound_url(url: str) -> str:
    """SSRF protection: allow only public http/https URLs; block loopback/private/metadata ranges."""
    parsed = urlparse((url or "").strip())
    if parsed.scheme not in ("http", "https"):
        raise ValueError(f"Blocked URL scheme '{parsed.scheme}'; only http/https allowed")
    host = (parsed.hostname or "").strip().lower()
    if not host or host in ("localhost", "metadata.google.internal", "metadata"):
        raise ValueError(f"Blocked internal/metadata host '{host}'")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved:
            raise ValueError(f"Blocked private/reserved IP address '{host}'")
    except ValueError as exc:
        if "Blocked" in str(exc):
            raise
    return url.strip()


def validate_upload_safety(
    filename: str,
    content_type: str,
    size_bytes: int,
    head_bytes: bytes = b"",
) -> dict[str, Any]:
    """Validate uploaded file extension, path safety, MIME, size, and basic magic bytes."""
    raw_name = (filename or "").strip()
    if not raw_name or ".." in raw_name or "/" in raw_name or "\\" in raw_name or "\x00" in raw_name:
        raise ValueError("Invalid or unsafe upload filename (path traversal rejected)")
    ext = Path(raw_name).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise ValueError(f"Disallowed file extension '{ext}'")
    if size_bytes <= 0 or size_bytes > MAX_UPLOAD_BYTES:
        raise ValueError(f"Upload size {size_bytes} bytes outside allowed range (1..{MAX_UPLOAD_BYTES})")
    ct = (content_type or "").lower().split(";", 1)[0].strip()
    if ct and not any(ct.startswith(p) for p in ALLOWED_MIME_PREFIXES):
        raise ValueError(f"Disallowed content type '{ct}'")
    if ext == ".png" and head_bytes and not head_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("File extension/content mismatch: expected PNG signature")
    if ext == ".pdf" and head_bytes and not head_bytes.startswith(b"%PDF-"):
        raise ValueError("File extension/content mismatch: expected PDF signature")
    safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "_", Path(raw_name).stem)[:64] or "upload"
    return {"safe_filename": f"{safe_stem}{ext}", "extension": ext, "content_type": ct, "size_bytes": size_bytes}


def get_permission_matrix() -> dict[str, list[str]]:
    return {role: sorted(perms) for role, perms in sorted(ROLE_PERMISSIONS.items())}
