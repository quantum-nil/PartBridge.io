"""Tests for PartBridge ERP & Accounting Integration Gateway (Prompt 11)."""

from __future__ import annotations

import shutil
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import database  # noqa: E402
import erp_gateway as erp  # noqa: E402


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_erp.db"
        shutil.copy2(src, tmp_db)
        old = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old


def test_all_four_connector_mappings():
    sup = {"id": "org-sup-1", "legal_name": "Deccan Bearings", "gst_code": "27AAACD3456H1Z9", "cluster": "MIDC Hingna"}
    item = {"mpn": "6205-2RS", "canonical_name": "Deep Groove Bearing 6205-2RS", "uom": "pcs", "category": "Bearings", "unit_price": 415.0}
    po = {"po_number": "PO-101", "supplier_org_id": "org-sup-1", "currency": "INR", "total_amount": 1660.0, "lines": [{"mpn": "6205-2RS", "quantity": 4, "unit_price": 415.0}]}

    sap = erp.ADAPTERS["sap_odata"].map_purchase_order(po)
    assert sap["PurchaseOrder"] == "PO-101" and sap["PurchaseOrderType"] == "NB"

    zoho = erp.ADAPTERS["zoho_books"].map_supplier(sup)
    assert zoho["contact_type"] == "vendor" and zoho["gst_no"] == "27AAACD3456H1Z9"

    tally_xml = erp.ADAPTERS["tally_prime"].map_purchase_order(po)
    assert "<ENVELOPE>" in tally_xml and "PO-101" in tally_xml

    ns = erp.ADAPTERS["netsuite"].map_item(item)
    assert ns["itemId"] == "6205-2RS" and ns["itemType"] == "InvtPart"


def test_idempotent_sync_conflict_detection_and_outbox():
    def run():
        with database.db_session() as conn:
            po = {"id": "po-1", "po_number": "PO-1", "supplier_org_id": "org-sup-1", "total_amount": 5000.0, "currency": "INR", "lines": []}
            r1 = erp.sync_canonical_entity(conn, "zoho_books", "purchase_order", po, idempotency_key="zoho-po-1")
            r2 = erp.sync_canonical_entity(conn, "zoho_books", "purchase_order", po, idempotency_key="zoho-po-1")
            assert r1["status"] in ("sandbox_ack", "synced")
            assert r2["duplicate_ignored"] is True

            # Outbox event created
            ob_cnt = conn.execute("SELECT COUNT(*) FROM outbox_events WHERE event_type = 'erp.zoho_books.purchase_order.sync'").fetchone()[0]
            assert ob_cnt == 1

            # Financial conflict must NOT silently overwrite
            conflict = erp.sync_canonical_entity(conn, "sap_odata", "purchase_order", po, idempotency_key="sap-po-conflict", existing_external_amount=6500.0)
            assert conflict["status"] == "conflict"
            assert conflict["requires_human_review"] is True

    _with_temp_db(run)


def test_three_way_reconciliation():
    ok = erp.reconcile_po_grn_invoice(10000.0, 10000.0, 10000.0)
    assert ok["matched"] is True and ok["status"] == "matched"

    bad = erp.reconcile_po_grn_invoice(10000.0, 9500.0, 10000.0)
    assert bad["matched"] is False and bad["status"] == "discrepancy" and len(bad["discrepancies"]) >= 1

    fx_bad = erp.reconcile_po_grn_invoice(100.0, 100.0, 100.0, currency_po="INR", currency_invoice="USD")
    assert fx_bad["matched"] is False and fx_bad["status"] == "currency_mismatch"


if __name__ == "__main__":
    for fn in [
        test_all_four_connector_mappings,
        test_idempotent_sync_conflict_detection_and_outbox,
        test_three_way_reconciliation,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL ERP GATEWAY TESTS PASSED")
