"""Complete System Integration Test Suite (Prompt 16).

Executes all 5 cross-module business workflows end-to-end on a single isolated
temporary copy of partbridge.db, verifying real persistence, state integrity,
security boundaries, and outbox linkage across every implemented module.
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

import data_modernization as dm  # noqa: E402
import database  # noqa: E402
import erp_gateway as erp  # noqa: E402
import inventory_intelligence as ii  # noqa: E402
import maintenance_engine as me  # noqa: E402
import multimodal_ai as mai  # noqa: E402
import outbox  # noqa: E402
import procurement_engine as pe  # noqa: E402
import search_engine as se  # noqa: E402
import security_rbac as sec  # noqa: E402
import spend_intelligence as sp  # noqa: E402
import supplier_intelligence as si  # noqa: E402


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_integration.db"
        shutil.copy2(src, tmp_db)
        old = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old


def test_workflow_a_industrial_part_procurement():
    """Search -> Compatibility -> Suppliers -> RFQ -> Quotes -> Compare -> SoD Approve -> PO -> GRN -> Inventory."""
    def run():
        with database.db_session() as conn:
            # 1. Search & compatibility
            parts = [dict(r) for r in conn.execute("SELECT id, mpn, canonical_name AS title, manufacturer, category FROM parts").fetchall()]
            srch = se.universal_search("SKF 6205-2RS", parts, limit=5)
            assert srch["total"] >= 1
            assert srch["results"][0]["compatibility"]["verdict"] == "exact_verified_match"

            # Hard bore conflict check
            q_bad = se.normalize_query("6205 bearing bore 30mm")
            assert se.evaluate_engineering_compatibility(q_bad, {"mpn": "6205-2RS"}, {"bore_mm": 25.0})["verdict"] == "incompatible"

            # 2. RFQ creation & state transitions
            rfq = pe.create_rfq(conn, "org-buyer-1", "u-buyer-1", "Line 2 Bearing Replacement", quantity=4, mpn="6205-2RS", category="Bearings", budget_amount=2000.0)
            rid = rfq["id"]
            pe.transition_rfq_state(conn, rid, "SUBMITTED", expected_version=1)
            pe.transition_rfq_state(conn, rid, "SUPPLIER_DISCOVERY", expected_version=2)
            pe.transition_rfq_state(conn, rid, "INVITATIONS_SENT", expected_version=3)
            pe.transition_rfq_state(conn, rid, "QUOTATIONS_RECEIVED", expected_version=4)

            # 3. Quotations (1 valid, 1 expired, 1 technically ineligible)
            q_valid = pe.submit_normalized_quotation(conn, rid, "org-sup-1", unit_price=400.0, quantity=4, freight=100.0, tax_rate_pct=18.0, lead_time_hours=8, valid_until="2099-01-01")
            pe.submit_normalized_quotation(conn, rid, "org-sup-2", unit_price=150.0, quantity=4, valid_until="2020-01-01")
            pe.submit_normalized_quotation(conn, rid, "org-sup-3", unit_price=100.0, quantity=4, technical_eligible=False, valid_until="2099-01-01")

            quotes = [dict(r) for r in conn.execute("SELECT * FROM rfq_quotations WHERE rfq_id = ?", (rid,)).fetchall()]
            ranked = pe.rank_quotations(quotes)
            assert ranked["recommended_quote_id"] == q_valid["id"]
            assert ranked["disqualified_count"] == 2

            # 4. Evaluation -> Approval (with SoD) -> PO
            pe.transition_rfq_state(conn, rid, "EVALUATION", expected_version=5)
            pe.transition_rfq_state(conn, rid, "APPROVAL", expected_version=6)
            chain = pe.create_approval_chain(conn, rid, requested_by="u-buyer-1", amount=q_valid["total_landed_cost"])
            pe.decide_approval(conn, chain[0]["id"], approver_id="u-mgr-2", approver_role="procurement_manager", decision="approved")
            pe.transition_rfq_state(conn, rid, "PURCHASE_ORDER", expected_version=7)

            po = dm.create_purchase_order(conn, "org-buyer-1", "org-sup-1", "PO-INT-A1", q_valid["total_landed_cost"], request_id=rid, idempotency_key="po-int-a1")
            assert po["id"].startswith("po-")

            # 5. Goods Receipt updates inventory atomically
            listing = conn.execute("SELECT id, quantity FROM inventory_listings WHERE part_id = 'part-6205' LIMIT 1").fetchone()
            qty_before = int(listing["quantity"])
            mv = dm.record_stock_movement(conn, listing["id"], "receipt", 4, actor_id="grn-clerk", reference_type="po", reference_id=po["id"], idempotency_key="grn-int-a1")
            assert mv["qty_after"] == qty_before + 4

            # 6. Spend reconciliation intact
            spend = sp.compute_spend_intelligence(conn)
            assert spend["reconciled"] is True

    _with_temp_db(run)


def test_workflow_b_maintenance_triggered_procurement():
    """Asset -> Approved BOM -> Emergency WO -> Shortage -> Linked RFQ -> Outbox -> WO Complete."""
    def run():
        with database.db_session() as conn:
            asset = me.create_asset(conn, "org-buyer-1", "INT-CONV-1", "Integration Conveyor", criticality="vital")
            me.link_approved_part_to_asset(conn, asset["id"], "part-6205", mpn="6205-2RS", required_qty=2, approval_status="oem_approved")
            wo = me.create_work_order(conn, "org-buyer-1", asset["id"], "Seized drive bearing", wo_type="emergency", priority="critical", failure_code="BRG-INT", required_part_id="part-6205", required_qty=999)
            proc = me.trigger_work_order_procurement(conn, wo["id"])
            assert proc["rfq_created"] is True and proc["shortage_qty"] > 0
            assert conn.execute("SELECT COUNT(*) FROM outbox_events WHERE event_type='maintenance.shortage_rfq_created'").fetchone()[0] >= 1
            me.complete_work_order(conn, wo["id"], downtime_minutes=90, repair_minutes=35)
            an = me.compute_maintenance_analytics(conn)
            assert an["total_assets"] == 1 and an["failure_codes"]["BRG-INT"] == 1

    _with_temp_db(run)


def test_workflow_c_inventory_optimization_loop():
    """ABC-XYZ -> Backtest -> Uncertain-LT ROP/SS -> Budget Optimization."""
    series = [0, 4, 0, 0, 6, 0, 0, 5, 0, 3, 0, 4]
    abc = ii.abc_classify([{"mpn": "6205-2RS", "annual_usage": 120, "unit_cost": 400}, {"mpn": "B-52", "annual_usage": 10, "unit_cost": 150}])
    assert abc[0]["abc_class"] == "A"
    xyz = ii.xyz_classify(series)
    assert xyz["xyz_class"] in ("X", "Y", "Z")
    bt = ii.backtest_intermittent_models(series, min_train=4)
    assert bt["best_model"] in bt["metrics"]
    pol = ii.compute_uncertain_rop_and_ss(on_hand=2, mean_daily_demand=0.5, std_daily_demand=0.3, mean_lead_time_days=5, std_lead_time_days=1.5, criticality="vital", unit_cost=400)
    plan = ii.optimize_budget_replenishment([{"mpn": "6205-2RS", **pol}], budget_inr=20000)
    assert plan["selected_count"] == 1


def test_workflow_d_erp_sync_outbox_and_reconciliation():
    """Canonical PO -> Outbox -> Zoho/Tally sync -> Conflict halt -> 3-way reconciliation."""
    def run():
        with database.db_session() as conn:
            po = {"id": "po-d1", "po_number": "PO-D1", "supplier_org_id": "org-sup-1", "total_amount": 8500.0, "currency": "INR", "lines": [{"mpn": "6205-2RS", "quantity": 10, "unit_price": 850.0}]}
            s1 = erp.sync_canonical_entity(conn, "zoho_books", "purchase_order", po, idempotency_key="d-zoho-1")
            s2 = erp.sync_canonical_entity(conn, "zoho_books", "purchase_order", po, idempotency_key="d-zoho-1")
            assert s1["status"] in ("sandbox_ack", "synced") and s2["duplicate_ignored"] is True
            conflict = erp.sync_canonical_entity(conn, "sap_odata", "purchase_order", po, idempotency_key="d-sap-c", existing_external_amount=9200.0)
            assert conflict["status"] == "conflict" and conflict["requires_human_review"] is True
            rec = erp.reconcile_po_grn_invoice(8500.0, 8500.0, 8500.0)
            assert rec["matched"] is True

    _with_temp_db(run)


def test_workflow_e_supplier_intel_ai_and_tenant_security():
    """Supplier scoring + Dedup + Secure AI Assistant + Cross-Tenant 403 rejection."""
    def run():
        with database.db_session() as conn:
            si.ensure_supplier_intel_tables(conn)
            orgs = [dict(r) for r in conn.execute("SELECT * FROM organisations WHERE type IN ('supplier_dealer','repair_shop')").fetchall()]
            offers = [dict(r) for r in conn.execute("SELECT * FROM offers").fetchall()]
            sc = si.compute_supplier_reliability(orgs[0], [o for o in offers if o["supplier_org_id"] == orgs[0]["id"]], [])
            assert 0 <= sc["performance_score"] <= 100 and 0 < sc["reliability_confidence"] <= 1
            assert si.detect_duplicate_suppliers(orgs) == []

            # AI assistant enforces RBAC & HITL proposal gate
            ai_ok = mai.run_secure_assistant(conn, "create po for 6205", actor_role="procurement_manager", enforce_rbac=True)
            assert ai_ok["requires_human_approval"] is True
            ai_deny = mai.run_secure_assistant(conn, "show spend", actor_role="engineer", enforce_rbac=True)
            assert ai_deny["status"] == "forbidden"

            # Cross-tenant RFQ access denied
            try:
                sec.require_org_scope({"role": "buyer", "org_id": "org-a"}, "org-b", force=True)
                raise AssertionError("Expected 403 cross-tenant denial")
            except HTTPException as exc:
                assert exc.status_code == 403

    _with_temp_db(run)


if __name__ == "__main__":
    for fn in [
        test_workflow_a_industrial_part_procurement,
        test_workflow_b_maintenance_triggered_procurement,
        test_workflow_c_inventory_optimization_loop,
        test_workflow_d_erp_sync_outbox_and_reconciliation,
        test_workflow_e_supplier_intel_ai_and_tenant_security,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL 5 END-TO-END SYSTEM INTEGRATION WORKFLOWS PASSED")
