"""Enterprise Security Hardening Tests (Prompt 03 — OWASP ASVS).

Explicitly verifies all 11 required attack scenarios:
1. Tenant A accessing Tenant B RFQs -> 403
2. Supplier accessing another supplier's quotations -> 403
3. Unauthorized PO approval -> 403
4. Privilege escalation -> 403
5. Refresh-token reuse -> 401 & session termination
6. Access after logout / logout-all -> revoked
7. Unauthorized inventory adjustment -> 403
8. Login throttling / rate-limit protection -> 429
9. Malicious file uploads (ext, traversal, spoofed magic bytes, oversize) -> ValueError
10. Unauthorized sensitive export -> 403
11. SSRF outbound URL guard -> ValueError
"""

from __future__ import annotations

import shutil
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import HTTPException  # noqa: E402

import auth  # noqa: E402
import database  # noqa: E402
import security_rbac as sec  # noqa: E402


def _assert_status(fn, expected: int, label: str):
    try:
        fn()
        raise AssertionError(f"{label}: expected HTTP {expected}, but succeeded")
    except HTTPException as exc:
        assert exc.status_code == expected, f"{label}: expected HTTP {expected}, got {exc.status_code}"


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_sec.db"
        shutil.copy2(src, tmp_db)
        old_path = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old_path


def test_cross_tenant_rfq_and_supplier_quote_isolation():
    tenant_a = {"sub": "u-a", "role": "procurement_manager", "org_id": "org-a"}
    supplier_1 = {"sub": "u-s1", "role": "supplier_user", "org_id": "org-sup-1"}
    super_admin = {"sub": "u-root", "role": "platform_super_admin", "org_id": "org-plat"}

    # Allowed same-tenant / super-admin
    sec.require_org_scope(tenant_a, "org-a", force=True)
    sec.require_org_scope(super_admin, "org-b", force=True)

    # Blocked cross-tenant RFQ & cross-supplier quotation
    _assert_status(lambda: sec.require_org_scope(tenant_a, "org-b", force=True), 403, "Tenant A -> B RFQ")
    _assert_status(lambda: sec.require_org_scope(supplier_1, "org-sup-2", force=True), 403, "Supplier 1 -> 2 Quote")


def test_rbac_po_approval_escalation_inventory_and_export():
    engineer = {"role": "engineer", "org_id": "org-a"}
    supplier_user = {"role": "supplier_user", "org_id": "org-sup-1"}
    auditor = {"role": "auditor", "org_id": "org-a"}
    proc_mgr = {"role": "procurement_manager", "org_id": "org-a"}
    inv_mgr = {"role": "inventory_manager", "org_id": "org-a"}

    # Allowed
    sec.require_permission(proc_mgr, "approve_po", force=True)
    sec.require_permission(inv_mgr, "manage_inventory", force=True)
    sec.require_permission(auditor, "export", force=True)

    # Denied
    _assert_status(lambda: sec.require_permission(engineer, "approve_po", force=True), 403, "Unauthorized PO approval")
    _assert_status(lambda: sec.require_permission(supplier_user, "manage_users", force=True), 403, "Privilege escalation")
    _assert_status(lambda: sec.require_permission(auditor, "manage_inventory", force=True), 403, "Auditor inventory adjust")
    _assert_status(lambda: sec.require_permission(engineer, "manage_inventory", force=True), 403, "Engineer inventory adjust")
    _assert_status(lambda: sec.require_permission(supplier_user, "export", force=True), 403, "Unauthorized export")


def test_refresh_reuse_and_logout_all_devices():
    def run():
        with database.db_session() as conn:
            s1 = auth.issue_refresh_session(conn, user_id="u-sec", role="buyer", org_id="org-a")
            s2 = auth.issue_refresh_session(conn, user_id="u-sec", role="buyer", org_id="org-a")
            rotated = auth.rotate_refresh_session(conn, s1["refresh_token"])
            assert rotated["refresh_token"] != s1["refresh_token"]

            # Reuse old token -> 401 & kills all remaining sessions
            _assert_status(lambda: auth.rotate_refresh_session(conn, s1["refresh_token"]), 401, "Refresh reuse")
            _assert_status(lambda: auth.rotate_refresh_session(conn, s2["refresh_token"]), 401, "Terminated session")

            # Logout-all revokes multiple active sessions
            s3 = auth.issue_refresh_session(conn, user_id="u-sec", role="buyer", org_id="org-a")
            s4 = auth.issue_refresh_session(conn, user_id="u-sec", role="buyer", org_id="org-a")
            revoked_count = sec.revoke_all_user_sessions(conn, "u-sec")
            assert revoked_count >= 2
            _assert_status(lambda: auth.rotate_refresh_session(conn, s3["refresh_token"]), 401, "Post logout-all s3")
            _assert_status(lambda: auth.rotate_refresh_session(conn, s4["refresh_token"]), 401, "Post logout-all s4")

    _with_temp_db(run)


def test_login_throttling():
    sec.reset_login_throttle("ip:test-1")
    for _ in range(5):
        sec.check_login_throttle("ip:test-1", max_attempts=5, window_seconds=60)
    _assert_status(lambda: sec.check_login_throttle("ip:test-1", max_attempts=5, window_seconds=60), 429, "Login throttle")
    sec.reset_login_throttle("ip:test-1")


def test_malicious_uploads_and_ssrf_guards():
    # Valid PNG
    ok = sec.validate_upload_safety("bearing-photo.png", "image/png", 1024, b"\x89PNG\r\n\x1a\nxxxx")
    assert ok["safe_filename"] == "bearing-photo.png"

    for args, label in [
        (("../../evil.png", "image/png", 100, b"\x89PNG\r\n\x1a\n"), "path traversal"),
        (("malware.exe", "application/octet-stream", 100, b"MZ"), "disallowed ext"),
        (("spoof.png", "image/png", 100, b"not-a-png"), "magic byte mismatch"),
        (("huge.pdf", "application/pdf", sec.MAX_UPLOAD_BYTES + 1, b"%PDF-1.4"), "oversized"),
    ]:
        try:
            sec.validate_upload_safety(*args)
            raise AssertionError(f"Expected upload rejection for {label}")
        except ValueError:
            pass

    assert sec.validate_outbound_url("https://api.example.com/hook").startswith("https://")
    for bad_url in [
        "http://127.0.0.1:8000/api/health",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "http://localhost/admin",
        "file:///etc/passwd",
    ]:
        try:
            sec.validate_outbound_url(bad_url)
            raise AssertionError(f"Expected SSRF rejection for {bad_url}")
        except ValueError:
            pass


if __name__ == "__main__":
    for fn in [
        test_cross_tenant_rfq_and_supplier_quote_isolation,
        test_rbac_po_approval_escalation_inventory_and_export,
        test_refresh_reuse_and_logout_all_devices,
        test_login_throttling,
        test_malicious_uploads_and_ssrf_guards,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL SECURITY HARDENING TESTS PASSED")
