"""Centralized Global Auth & RBAC Policy Guard for PartBridge.io (P03).

Uniformly enforces Bearer JWT authentication and permission-level RBAC across
ALL routes (main.py, enterprise_routes.py, and industrial_routes.py) whenever
PARTBRIDGE_ENFORCE_AUTH=true.

In local dev/demo mode (PARTBRIDGE_ENFORCE_AUTH unset/false), requests proceed
unblocked while still attaching optional authenticated user context if present.
"""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException, Request

from auth import decode_access_token, is_auth_enforced
from security_rbac import has_permission

# Explicit, minimal unauthenticated allowlist
PUBLIC_PATHS: frozenset[str] = frozenset({
    "/",
    "/api/health",
    "/api/health/live",
    "/api/health/ready",
    "/metrics",
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/refresh",
    "/api/auth/logout",
    "/api/auth/sso/status",
    "/api/auth/sso/login",
    "/api/auth/sso/callback",
    "/api/security/permissions",
    "/api/system/integrations",
    "/docs",
    "/redoc",
    "/openapi.json",
    "/favicon.ico",
})


def is_public_request(method: str, path: str) -> bool:
    """Return True if the request is CORS preflight or on the public allowlist."""
    if method.upper() == "OPTIONS":
        return True
    norm = path.rstrip("/") or "/"
    if norm in PUBLIC_PATHS or path in PUBLIC_PATHS:
        return True
    return False


def resolve_required_permission(method: str, path: str) -> str:
    """Map any (HTTP method, path) to the required RBAC permission from ALL_PERMISSIONS."""
    m = method.upper()
    p = path.lower().rstrip("/") or "/"

    # Export endpoints
    if p.endswith(".csv") or "/export" in p:
        return "export"

    # Admin, system, outbox, auth session inspection, ERP & supplier verification
    if (
        p.startswith("/api/admin/")
        or p == "/api/admin"
        or p.startswith("/api/erp/")
        or p.startswith("/api/auth/sessions")
        or p.startswith("/api/catalog/import/commit")
        or p.endswith("/verify")
        or p.endswith("/verify-check")
    ):
        return "manage_integrations"

    # Financial / spend / billing / contracts / reconciliation
    if (
        p.startswith("/api/spend/")
        or p.startswith("/api/billing")
        or p.startswith("/api/inventory/valuation")
        or p.startswith("/api/inventory/dead-stock")
        or p.startswith("/api/erp/reconcile")
    ):
        return "view_financial"

    # Procurement approvals & purchase order creation
    if (
        p.startswith("/api/procurement/approvals/")
        or (m in ("POST", "PUT", "PATCH", "DELETE") and p.startswith("/api/purchase-orders"))
    ):
        return "approve_po"

    # Inventory stock mutations
    if m in ("POST", "PUT", "PATCH", "DELETE") and p.startswith("/api/inventory"):
        # Read-only computation POSTs (backtest / optimize-budget) only require read
        if p.endswith("/backtest") or p.endswith("/optimize-budget"):
            return "read"
        return "manage_inventory"

    # Standard HTTP verb fallback
    if m == "GET" or m == "HEAD":
        return "read"
    if m == "DELETE":
        return "delete"
    if m in ("PUT", "PATCH"):
        return "update"
    return "create"


def check_request_auth(request: Request) -> dict[str, Any] | None:
    """Verify JWT & RBAC for a request when PARTBRIDGE_ENFORCE_AUTH=true.

    Raises HTTPException(401) for missing/invalid/expired tokens, and
    HTTPException(403) when the authenticated role lacks the required permission.
    """
    method = request.method
    path = request.url.path

    # Always allow public routes & CORS preflight
    if is_public_request(method, path):
        return None

    # Parse optional Authorization header (useful even when enforcement is off)
    auth_header = request.headers.get("authorization") or ""
    user: dict[str, Any] | None = None
    if auth_header.lower().startswith("bearer "):
        token = auth_header.split(" ", 1)[1].strip()
        if token:
            try:
                user = decode_access_token(token)
            except HTTPException:
                if is_auth_enforced():
                    raise
                user = None

    if not is_auth_enforced():
        if user is not None:
            request.state.user = user
        return user

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Bearer authentication token required (PARTBRIDGE_ENFORCE_AUTH=true)",
        )

    required_perm = resolve_required_permission(method, path)
    role = user.get("role")
    if not has_permission(role, required_perm):
        raise HTTPException(
            status_code=403,
            detail=f"Forbidden: role '{role}' lacks permission '{required_perm}' for {method} {path}",
        )

    request.state.user = user
    return user
