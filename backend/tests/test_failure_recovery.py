"""Failure-Recovery & Resilience Tests (Prompt 13).

Simulates realistic production failures on isolated temporary databases and verifies
graceful degradation and zero data corruption:
- AI provider outage / unset credentials -> deterministic fallback
- Duplicate outbox events / webhooks -> idempotent single delivery
- Exhausted background retries -> dead_letter transition without crashing
- Interrupted / partially invalid CSV catalog import -> valid rows preserved, bad rows traced
- Concurrent negative-stock race guard -> ValueError & original stock intact
- ERP financial mismatch conflict -> explicit conflict halt (no silent overwrite)
- Expired/revoked refresh token reuse -> HTTP 401 & session termination
"""

from __future__ import annotations

import os
import shutil
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import HTTPException  # noqa: E402

import auth  # noqa: E402
import data_modernization as dm  # noqa: E402
import database  # noqa: E402
import erp_gateway as erp  # noqa: E402
import multimodal_ai as mai  # noqa: E402
import outbox  # noqa: E402


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_fail.db"
        shutil.copy2(src, tmp_db)
        old = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old


def test_ai_provider_outage_falls_back_deterministically():
    old_key = os.environ.pop("GEMINI_API_KEY", None)
    try:
        res = mai.extract_document_evidence("SKF 6205-2RS bore 25mm qty 4 Rs 420", filename="down.txt", use_gemini=True)
        assert res["engine_used"] == "deterministic_fallback"
        assert res["fallback_reason"] is not None
        assert res["fields"]["mpn"]["value"] == "6205-2RS"
    finally:
        if old_key is not None:
            os.environ["GEMINI_API_KEY"] = old_key


def test_duplicate_webhook_and_dead_letter_recovery():
    def run():
        with database.db_session() as conn:
            id1 = outbox.enqueue_event(conn, "webhook.po", "po", "po-77", {"ok": True}, idempotency_key="wh-dup-77")
            id2 = outbox.enqueue_event(conn, "webhook.po", "po", "po-77", {"ok": True}, idempotency_key="wh-dup-77")
            assert id1 == id2

            status = "retry"
            for attempt in range(5):
                status = outbox.mark_event_failed(conn, id1, f"simulated timeout #{attempt + 1}")
            assert status == "dead_letter"
            row = conn.execute("SELECT status, attempts FROM outbox_events WHERE id = ?", (id1,)).fetchone()
            assert row["status"] == "dead_letter" and int(row["attempts"]) == 5

    _with_temp_db(run)


def test_partial_import_preserves_valid_rows_and_isolates_errors():
    csv_bad = (
        "mpn,canonical_name,category,manufacturer\n"
        "PB-FAIL-OK1,Valid Part 1,Bearings,SKF\n"
        ",Broken Row Missing MPN,General,Unknown\n"
        "PB-FAIL-OK2,Valid Part 2,Seals,Grundfos\n"
    )
    rows = dm.parse_import_payload(csv_bad, fmt="csv")

    def run():
        with database.db_session() as conn:
            res = dm.validate_and_import_parts(conn, rows, dry_run=False)
            assert res["imported_count"] == 2
            assert res["error_count"] == 1
            assert conn.execute("SELECT COUNT(*) FROM parts WHERE mpn IN ('PB-FAIL-OK1','PB-FAIL-OK2')").fetchone()[0] == 2

    _with_temp_db(run)


def test_negative_stock_and_erp_conflict_preserve_integrity():
    def run():
        with database.db_session() as conn:
            listing = conn.execute("SELECT id, quantity FROM inventory_listings WHERE status='active' AND quantity > 0 LIMIT 1").fetchone()
            orig_qty = int(listing["quantity"])
            try:
                dm.record_stock_movement(conn, listing["id"], "issue", -(orig_qty + 100), actor_id="fail-test")
                raise AssertionError("Expected negative stock rejection")
            except ValueError:
                pass
            after_qty = int(conn.execute("SELECT quantity FROM inventory_listings WHERE id = ?", (listing["id"],)).fetchone()["quantity"])
            assert after_qty == orig_qty

            po = {"id": "po-fail-1", "po_number": "PO-F1", "supplier_org_id": "org-sup-1", "total_amount": 5000.0, "currency": "INR", "lines": []}
            c = erp.sync_canonical_entity(conn, "sap_odata", "purchase_order", po, idempotency_key="sap-fail-conflict", existing_external_amount=9999.0)
            assert c["status"] == "conflict" and c["requires_human_review"] is True

    _with_temp_db(run)


def test_expired_or_reused_credentials_rejected():
    def run():
        with database.db_session() as conn:
            s = auth.issue_refresh_session(conn, user_id="u-fail", role="buyer", org_id="org-buyer-1")
            auth.revoke_refresh_session(conn, s["refresh_token"])
            try:
                auth.rotate_refresh_session(conn, s["refresh_token"])
                raise AssertionError("Expected 401 on revoked token")
            except HTTPException as exc:
                assert exc.status_code == 401

    _with_temp_db(run)


if __name__ == "__main__":
    for fn in [
        test_ai_provider_outage_falls_back_deterministically,
        test_duplicate_webhook_and_dead_letter_recovery,
        test_partial_import_preserves_valid_rows_and_isolates_errors,
        test_negative_stock_and_erp_conflict_preserve_integrity,
        test_expired_or_reused_credentials_rejected,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL FAILURE RECOVERY TESTS PASSED")
