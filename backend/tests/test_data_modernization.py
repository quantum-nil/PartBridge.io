"""Tests for PartBridge Database Modernization (Prompt 02)."""

from __future__ import annotations

import shutil
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import data_modernization as dm  # noqa: E402
import database  # noqa: E402


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_modern.db"
        shutil.copy2(src, tmp_db)
        old_path = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old_path


def test_schema_upgrade_idempotent_and_indexes_created():
    def run():
        with database.db_session() as conn:
            res1 = dm.apply_enterprise_schema_upgrade(conn)
            res2 = dm.apply_enterprise_schema_upgrade(conn)
            assert res1["status"] == "ok" and res2["status"] == "ok"
            tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
            assert {"stock_movements", "purchase_orders", "assets"}.issubset(tables)
            idxs = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='index'").fetchall()}
            assert "idx_requests_buyer_status" in idxs
            assert "idx_audit_entity" in idxs
            assert "idx_stock_movements_listing" in idxs

    _with_temp_db(run)


def test_stock_movement_prevents_negative_and_is_idempotent():
    def run():
        with database.db_session() as conn:
            listing = conn.execute(
                "SELECT id, quantity FROM inventory_listings WHERE status='active' AND quantity >= 3 LIMIT 1"
            ).fetchone()
            lid = listing["id"]
            qty0 = int(listing["quantity"])

            mv1 = dm.record_stock_movement(conn, lid, "issue", -2, actor_id="u1", reason="WO-1", idempotency_key="mv-idem-1")
            mv2 = dm.record_stock_movement(conn, lid, "issue", -2, actor_id="u1", reason="WO-1", idempotency_key="mv-idem-1")
            assert mv1["qty_after"] == qty0 - 2
            assert mv2["duplicate_ignored"] is True

            try:
                dm.record_stock_movement(conn, lid, "issue", -(qty0 + 50), actor_id="u1", reason="Too much")
                raise AssertionError("Expected negative stock rejection")
            except ValueError as exc:
                assert "Negative inventory rejected" in str(exc)

    _with_temp_db(run)


def test_purchase_order_idempotency_and_duplicate_rejection():
    def run():
        with database.db_session() as conn:
            po1 = dm.create_purchase_order(conn, "org-buy-1", "org-sup-1", "PO-2026-001", 75000.0, idempotency_key="po-idem-1")
            assert po1["status"] == "pending_approval"
            po2 = dm.create_purchase_order(conn, "org-buy-1", "org-sup-1", "PO-2026-001", 75000.0, idempotency_key="po-idem-1")
            assert po2["duplicate_ignored"] is True
            try:
                dm.create_purchase_order(conn, "org-buy-1", "org-sup-1", "PO-2026-001", 1000.0)
                raise AssertionError("Expected duplicate PO number rejection")
            except ValueError as exc:
                assert "Duplicate PO number" in str(exc)

    _with_temp_db(run)


def test_validated_import_preview_and_commit():
    def run():
        csv_text = (
            "part_no,title,cat,maker\n"
            "6205-2RS,Dup Bearing,Bearings,SKF\n"
            "PB-NEW-9001,Industrial Oil Seal 9001,Seals & Gaskets,SKF\n"
            ",Missing MPN Row,General,Acme\n"
        )
        rows = dm.parse_import_payload(csv_text, fmt="csv")
        cmap = {"mpn": "part_no", "canonical_name": "title", "category": "cat", "manufacturer": "maker"}
        with database.db_session() as conn:
            prev = dm.validate_and_import_parts(conn, rows, column_map=cmap, dry_run=True)
            assert prev["valid_count"] == 1
            assert prev["duplicate_count"] == 1
            assert prev["error_count"] == 1
            assert prev["imported_count"] == 0

            committed = dm.validate_and_import_parts(conn, rows, column_map=cmap, dry_run=False)
            assert committed["imported_count"] == 1
            found = conn.execute("SELECT mpn FROM parts WHERE mpn = 'PB-NEW-9001'").fetchone()
            assert found is not None

    _with_temp_db(run)


if __name__ == "__main__":
    for fn in [
        test_schema_upgrade_idempotent_and_indexes_created,
        test_stock_movement_prevents_negative_and_is_idempotent,
        test_purchase_order_idempotency_and_duplicate_rejection,
        test_validated_import_preview_and_commit,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL DATA MODERNIZATION TESTS PASSED")
