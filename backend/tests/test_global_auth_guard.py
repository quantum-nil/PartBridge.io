"""Comprehensive Tests for Global Per-Route Auth & Startup Guard (P03).

Verifies:
1. Startup guard refuses PARTBRIDGE_ENFORCE_AUTH=true with default or <32-char JWT secret.
2. Startup guard passes with a strong >=32-char custom JWT secret.
3. Route-to-permission policy mapping across main.py, enterprise_routes.py, and industrial_routes.py.
4. Public allowlist and CORS OPTIONS preflight bypass auth even when enforced.
5. Missing, malformed, tampered, and expired Bearer tokens return HTTP 401.
6. Authenticated roles lacking required permission return HTTP 403.
7. Authorized roles succeed (200) and security headers are emitted even on 401/403 responses.
8. Dev/demo mode (PARTBRIDGE_ENFORCE_AUTH=false) leaves existing workflows unblocked.
"""

from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import HTTPException  # noqa: E402
from starlette.requests import Request  # noqa: E402

import auth  # noqa: E402
import auth_middleware as am  # noqa: E402
import main  # noqa: E402

STRONG_SECRET = "prod-secret-key-with-more-than-32-bytes-entropy-2026"


def _make_request(method: str, path: str, headers: dict[str, str] | None = None) -> Request:
    raw_headers = [(k.lower().encode("latin-1"), v.encode("latin-1")) for k, v in (headers or {}).items()]
    scope = {
        "type": "http",
        "method": method,
        "path": path,
        "raw_path": path.encode("latin-1"),
        "query_string": b"",
        "headers": raw_headers,
        "client": ("127.0.0.1", 12345),
        "scheme": "http",
        "server": ("127.0.0.1", 8000),
    }
    return Request(scope)


def _with_env(updates: dict[str, str | None], fn):
    saved = {k: os.environ.get(k) for k in updates}
    try:
        for k, v in updates.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        return fn()
    finally:
        for k, v in saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v


def test_startup_guard_blocks_unsafe_secrets():
    # Default secret + enforce=true -> RuntimeError
    def case_default():
        try:
            auth.assert_production_security()
            raise AssertionError("Expected RuntimeError for default JWT secret")
        except RuntimeError as exc:
            assert "PARTBRIDGE_JWT_SECRET" in str(exc)

    _with_env({"PARTBRIDGE_ENFORCE_AUTH": "true", "PARTBRIDGE_JWT_SECRET": None}, case_default)

    # Short secret + enforce=true -> RuntimeError
    def case_short():
        try:
            auth.assert_production_security()
            raise AssertionError("Expected RuntimeError for short JWT secret")
        except RuntimeError:
            pass

    _with_env({"PARTBRIDGE_ENFORCE_AUTH": "true", "PARTBRIDGE_JWT_SECRET": "too-short"}, case_short)

    # Strong secret + enforce=true -> OK
    _with_env({"PARTBRIDGE_ENFORCE_AUTH": "true", "PARTBRIDGE_JWT_SECRET": STRONG_SECRET}, auth.assert_production_security)

    # enforce=false -> OK even with default secret
    _with_env({"PARTBRIDGE_ENFORCE_AUTH": "false", "PARTBRIDGE_JWT_SECRET": None}, auth.assert_production_security)


def test_permission_policy_mapping():
    assert am.resolve_required_permission("GET", "/api/inventory") == "read"
    assert am.resolve_required_permission("POST", "/api/inventory/movements") == "manage_inventory"
    assert am.resolve_required_permission("GET", "/api/inventory/abc-xyz") == "read"
    assert am.resolve_required_permission("POST", "/api/inventory/backtest") == "read"
    assert am.resolve_required_permission("GET", "/api/spend/intelligence") == "view_financial"
    assert am.resolve_required_permission("GET", "/api/inventory/valuation") == "view_financial"
    assert am.resolve_required_permission("POST", "/api/purchase-orders") == "approve_po"
    assert am.resolve_required_permission("POST", "/api/procurement/approvals/apr-1/decide") == "approve_po"
    assert am.resolve_required_permission("GET", "/api/admin/outbox") == "manage_integrations"
    assert am.resolve_required_permission("GET", "/api/erp/connectors") == "manage_integrations"
    assert am.resolve_required_permission("GET", "/api/auth/sessions") == "manage_integrations"
    assert am.resolve_required_permission("POST", "/api/catalog/import/commit") == "manage_integrations"
    assert am.resolve_required_permission("GET", "/api/tasks/export.csv") == "export"
    assert am.resolve_required_permission("DELETE", "/api/tasks/t-1") == "delete"
    assert am.resolve_required_permission("PATCH", "/api/tasks/t-1") == "update"


def test_global_auth_enforcement_matrix():
    def run():
        # Public allowlist & OPTIONS always allowed
        for method, path in [
            ("GET", "/api/health"),
            ("GET", "/api/health/live"),
            ("GET", "/api/health/ready"),
            ("GET", "/metrics"),
            ("POST", "/api/auth/login"),
            ("POST", "/api/auth/register"),
            ("POST", "/api/auth/refresh"),
            ("GET", "/api/security/permissions"),
            ("OPTIONS", "/api/inventory/movements"),
        ]:
            assert am.check_request_auth(_make_request(method, path)) is None

        # Protected routes across ALL 3 routers require token (401)
        for method, path in [
            ("GET", "/api/inventory"),                # main.py
            ("GET", "/api/ai/logs"),                  # enterprise_routes.py
            ("GET", "/api/search/universal"),         # industrial_routes.py
            ("GET", "/api/spend/intelligence"),       # industrial_routes.py
            ("GET", "/api/admin/outbox"),             # industrial_routes.py
            ("POST", "/api/purchase-orders"),         # industrial_routes.py
        ]:
            try:
                am.check_request_auth(_make_request(method, path))
                raise AssertionError(f"Expected 401 for {method} {path}")
            except HTTPException as exc:
                assert exc.status_code == 401

        # Tampered token -> 401
        tok_eng = auth.create_access_token({"sub": "u-eng", "role": "engineer", "org_id": "org-a"})
        try:
            am.check_request_auth(_make_request("GET", "/api/inventory", {"Authorization": f"Bearer {tok_eng}tampered"}))
            raise AssertionError("Expected 401 for tampered token")
        except HTTPException as exc:
            assert exc.status_code == 401

        # Expired token -> 401
        tok_exp = auth.create_access_token({"sub": "u-eng", "role": "engineer", "org_id": "org-a"}, ttl_seconds=-10)
        try:
            am.check_request_auth(_make_request("GET", "/api/inventory", {"Authorization": f"Bearer {tok_exp}"}))
            raise AssertionError("Expected 401 for expired token")
        except HTTPException as exc:
            assert exc.status_code == 401

        # RBAC denials (403)
        for method, path in [
            ("GET", "/api/spend/intelligence"),
            ("GET", "/api/admin/outbox"),
            ("POST", "/api/purchase-orders"),
            ("POST", "/api/inventory/movements"),
            ("GET", "/api/tasks/export.csv"),
        ]:
            try:
                am.check_request_auth(_make_request(method, path, {"Authorization": f"Bearer {tok_eng}"}))
                raise AssertionError(f"Expected 403 for engineer {method} {path}")
            except HTTPException as exc:
                assert exc.status_code == 403

        # Authorized roles pass
        tok_mgr = auth.create_access_token({"sub": "u-mgr", "role": "procurement_manager", "org_id": "org-a"})
        tok_adm = auth.create_access_token({"sub": "u-adm", "role": "admin", "org_id": "org-admin"})
        assert am.check_request_auth(_make_request("GET", "/api/spend/intelligence", {"Authorization": f"Bearer {tok_mgr}"}))["role"] == "procurement_manager"
        assert am.check_request_auth(_make_request("POST", "/api/purchase-orders", {"Authorization": f"Bearer {tok_mgr}"}))["role"] == "procurement_manager"
        assert am.check_request_auth(_make_request("GET", "/api/admin/outbox", {"Authorization": f"Bearer {tok_adm}"}))["role"] == "admin"

    _with_env({"PARTBRIDGE_ENFORCE_AUTH": "true", "PARTBRIDGE_JWT_SECRET": STRONG_SECRET}, run)


def test_middleware_emits_security_headers_on_401():
    async def _run():
        from starlette.responses import PlainTextResponse

        async def _next(_req):
            return PlainTextResponse("ok")

        resp = await main.rate_limit_middleware(_make_request("GET", "/api/spend/intelligence"), _next)
        assert resp.status_code == 401
        assert resp.headers["X-Content-Type-Options"] == "nosniff"
        assert resp.headers["X-Frame-Options"] == "DENY"
        assert resp.headers["X-Request-ID"].startswith("pb-")

    _with_env({"PARTBRIDGE_ENFORCE_AUTH": "true", "PARTBRIDGE_JWT_SECRET": STRONG_SECRET}, lambda: asyncio.run(_run()))


def test_dev_mode_unblocked():
    _with_env(
        {"PARTBRIDGE_ENFORCE_AUTH": "false"},
        lambda: am.check_request_auth(_make_request("GET", "/api/spend/intelligence")),
    )


if __name__ == "__main__":
    for fn in [
        test_startup_guard_blocks_unsafe_secrets,
        test_permission_policy_mapping,
        test_global_auth_enforcement_matrix,
        test_middleware_emits_security_headers_on_401,
        test_dev_mode_unblocked,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL GLOBAL AUTH GUARD TESTS PASSED")
