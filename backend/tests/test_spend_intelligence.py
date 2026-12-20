"""Tests for Enterprise Vendor & Spend Intelligence Engine (Prompt 09)."""

from __future__ import annotations

import shutil
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import database  # noqa: E402
import spend_intelligence as sp  # noqa: E402


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_spend.db"
        shutil.copy2(src, tmp_db)
        old = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old


def test_hhi_and_consolidation():
    assert sp.compute_hhi({"A": 100}) == 10000.0
    assert sp.compute_hhi({"A": 50, "B": 50}) == 5000.0
    assert sp.compute_hhi({"A": 25, "B": 25, "C": 25, "D": 25}) == 2500.0
    opps = sp.find_consolidation_opportunities([
        {"category": "Bearings", "supplier_name": "Alpha", "unit_price": 380},
        {"category": "Bearings", "supplier_name": "Beta", "unit_price": 460},
    ])
    assert len(opps) == 1
    assert opps[0]["requires_human_review"] is True
    assert opps[0]["price_spread_inr"] == 80.0


def test_contracts_variance_and_spend_reconciliation():
    def run():
        with database.db_session() as conn:
            cnt = sp.create_vendor_contract(
                conn,
                org_id="org-buyer-1",
                supplier_org_id="org-sup-1",
                contract_number="CNT-2026-01",
                title="Annual Bearings Contract",
                valid_from="2026-01-01",
                valid_until="2027-12-31",
                items=[{"mpn": "6205-2RS", "category": "Bearings", "negotiated_unit_price": 390.0, "min_order_qty": 4}],
            )
            assert cnt["line_items"] == 1

            ok_var = sp.check_contract_price_variance(conn, "org-sup-1", "6205-2RS", 410.0)
            assert ok_var["under_contract"] is True
            assert ok_var["flag"] == "over_contract_price"
            assert ok_var["variance_amount"] == 20.0

            maverick = sp.check_contract_price_variance(conn, "org-sup-3", "6205-2RS", 450.0)
            assert maverick["maverick_spend"] is True

            spend = sp.compute_spend_intelligence(conn)
            assert spend["reconciled"] is True
            assert abs(spend["contract_spend"] + spend["maverick_spend"] - spend["total_spend"]) < 0.01

            risks = sp.compute_vendor_risks(conn)
            assert "vendors" in risks and "expiring_contracts_30d" in risks

    _with_temp_db(run)


if __name__ == "__main__":
    test_hhi_and_consolidation()
    print("PASS: test_hhi_and_consolidation")
    test_contracts_variance_and_spend_reconciliation()
    print("PASS: test_contracts_variance_and_spend_reconciliation")
    print("ALL SPEND INTELLIGENCE TESTS PASSED")
