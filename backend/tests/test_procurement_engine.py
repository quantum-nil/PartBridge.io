"""Tests for Enterprise Procurement & RFQ Intelligence (Prompt 06)."""

from __future__ import annotations

import shutil
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import database  # noqa: E402
import procurement_engine as pe  # noqa: E402


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_proc.db"
        shutil.copy2(src, tmp_db)
        old = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old


def test_rfq_state_machine_and_concurrency():
    def run():
        with database.db_session() as conn:
            r1 = pe.create_rfq(conn, "org-buyer-1", "u-buy-1", "Urgent 6205-2RS", 4, idempotency_key="rfq-idem-1")
            r2 = pe.create_rfq(conn, "org-buyer-1", "u-buy-1", "Urgent 6205-2RS", 4, idempotency_key="rfq-idem-1")
            assert r2["duplicate_ignored"] is True
            rid = r1["id"]

            # Invalid skip DRAFT -> COMPLETED must fail
            try:
                pe.transition_rfq_state(conn, rid, "COMPLETED")
                raise AssertionError("Expected invalid transition rejection")
            except ValueError as exc:
                assert "Invalid RFQ transition" in str(exc)

            # Valid progression
            t1 = pe.transition_rfq_state(conn, rid, "SUBMITTED", expected_version=1)
            assert t1["state"] == "SUBMITTED" and t1["version"] == 2

            # Stale version conflict must fail
            try:
                pe.transition_rfq_state(conn, rid, "SUPPLIER_DISCOVERY", expected_version=1)
                raise AssertionError("Expected optimistic concurrency conflict")
            except ValueError as exc:
                assert "concurrency" in str(exc).lower()

    _with_temp_db(run)


def test_total_landed_cost_and_mixed_currency_guard():
    tlc = pe.calculate_total_landed_cost(unit_price=400, quantity=4, freight=200, handling=50, tax_rate_pct=18, other_costs=25)
    # product=1600, taxable=1850, tax=333, other=25 => 2208.0
    assert tlc["total_landed_cost"] == 2208.0
    try:
        pe.calculate_total_landed_cost(unit_price=10, quantity=1, currency="USD", base_currency="INR")
        raise AssertionError("Expected mixed-currency rejection without FX rate")
    except ValueError as exc:
        assert "FX" in str(exc) or "currency" in str(exc).lower()


def test_quotation_ranking_disqualifies_cheap_ineligible_and_expired():
    quotes = [
        {"id": "cheap-bad", "total_landed_cost": 500, "lead_time_hours": 4, "warranty_months": 24, "technical_eligible": 0, "compliance_eligible": 1, "valid_until": "2099-01-01"},
        {"id": "expired", "total_landed_cost": 600, "lead_time_hours": 4, "warranty_months": 24, "technical_eligible": 1, "compliance_eligible": 1, "valid_until": "2020-01-01"},
        {"id": "valid-good", "total_landed_cost": 1800, "lead_time_hours": 12, "warranty_months": 12, "technical_eligible": 1, "compliance_eligible": 1, "valid_until": "2099-01-01"},
    ]
    res = pe.rank_quotations(quotes)
    assert res["recommended_quote_id"] == "valid-good"
    assert res["disqualified_count"] == 2


def test_approval_segregation_of_duties_and_rejection_reason():
    def run():
        with database.db_session() as conn:
            r = pe.create_rfq(conn, "org-buyer-1", "u-creator", "PLC Replacements", 2, budget_amount=90000)
            chain = pe.create_approval_chain(conn, r["id"], requested_by="u-creator", amount=90000)
            assert len(chain) == 2  # 50k..250k requires 2 approval levels

            # SoD: creator cannot approve own RFQ
            try:
                pe.decide_approval(conn, chain[0]["id"], approver_id="u-creator", approver_role="procurement_manager", decision="approved")
                raise AssertionError("Expected SoD violation")
            except ValueError as exc:
                assert "Segregation of Duties" in str(exc)

            # Rejection requires reason
            try:
                pe.decide_approval(conn, chain[0]["id"], approver_id="u-mgr", approver_role="procurement_manager", decision="rejected", reason="")
                raise AssertionError("Expected rejection reason requirement")
            except ValueError:
                pass

            ok = pe.decide_approval(conn, chain[0]["id"], approver_id="u-mgr", approver_role="procurement_manager", decision="approved")
            assert ok["status"] == "approved"
            dash = pe.compute_procurement_dashboard(conn)
            assert dash["total_rfqs"] >= 1 and dash["pending_approvals"] >= 1

    _with_temp_db(run)


if __name__ == "__main__":
    for fn in [
        test_rfq_state_machine_and_concurrency,
        test_total_landed_cost_and_mixed_currency_guard,
        test_quotation_ranking_disqualifies_cheap_ineligible_and_expired,
        test_approval_segregation_of_duties_and_rejection_reason,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL PROCUREMENT ENGINE TESTS PASSED")
