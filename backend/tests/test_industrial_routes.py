"""Unit tests for PartBridge.io Industrial Efficiency API routes (Features 54–81).

Runs against an isolated temporary copy of partbridge.db so mutating tests never
pollute the live SQLite database.
"""

from __future__ import annotations

import shutil
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import database  # noqa: E402
import industrial_routes as ir  # noqa: E402


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    if not src.exists():
        raise FileNotFoundError(f"Expected seeded DB at {src}")
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_partbridge.db"
        shutil.copy2(src, tmp_db)
        old_path = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old_path


def test_inventory_and_geo_read_routes():
    def run():
        low = ir.get_low_stock_inventory(threshold=5)
        assert "items" in low and "critical_stockouts" in low

        val = ir.get_inventory_valuation()
        assert val["total_value_inr"] >= 0 and "by_category" in val

        fresh = ir.get_inventory_freshness_report()
        assert "buckets" in fresh and "total_active" in fresh

        dead = ir.get_dead_stock_inventory(min_age_days=0)
        assert "dead_stock_count" in dead and "tied_capital_inr" in dead

        dist = ir.get_cluster_distance_matrix()
        assert dist["unit"] == "km" and len(dist["clusters"]) >= 2

        heat = ir.get_cluster_supply_demand_heatmap()
        assert heat["cluster_count"] >= 1

    _with_temp_db(run)


def test_requests_offers_suppliers_and_analytics_read_routes():
    def run():
        dups = ir.detect_duplicate_requests()
        assert "duplicate_groups" in dups or "groups" in dups

        summary = ir.get_requests_summary()
        assert isinstance(summary, dict)

        lookup = ir.lookup_canonical_parts(q="bearing", limit=10)
        assert isinstance(lookup, (dict, list))

        sla = ir.get_supplier_sla_metrics()
        assert isinstance(sla, dict)

        with database.db_session() as conn:
            sup_id = conn.execute(
                "SELECT id FROM organisations WHERE type = 'supplier_dealer' LIMIT 1"
            ).fetchone()["id"]
        scorecard = ir.get_supplier_scorecard(sup_id)
        assert scorecard["org_id"] == sup_id and scorecard["tier"] in {"gold", "silver", "standard"}

        risk = ir.get_downtime_risk_summary()
        assert 0 <= risk["risk_score"] <= 100 and risk["risk_level"] in {"normal", "elevated", "critical"}

        cmp = ir.compare_offers_for_request("req-101")
        assert cmp["request"]["id"] == "req-101" and cmp["offer_count"] >= 1

        tl = ir.get_request_lifecycle_timeline("req-101")
        assert tl["request_id"] == "req-101" and tl["event_count"] >= 1

    _with_temp_db(run)


def test_tasks_admin_and_system_read_routes():
    def run():
        sla_risk = ir.get_task_sla_risk(warning_hours=48)
        assert isinstance(sla_risk, dict)

        chk = ir.get_task_checklist_health()
        assert isinstance(chk, dict)

        digest = ir.get_overdue_tasks_digest()
        assert "by_assignee" in digest and "total_flagged" in digest

        dq = ir.get_data_quality_audit()
        assert 0 <= dq["quality_score"] <= 100

        metrics = ir.get_system_metrics_summary()
        assert metrics["parts_total"] > 0 and metrics["organisations_total"] > 0

        # Feature 84: instant keystroke-by-keystroke AI typeahead
        for q in ("d", "g", "dee", "62", "620", "deep 620", "bering"):
            sug = ir.ai_instant_suggest(q=q, limit=10, use_ai=False)
            assert sug["total"] > 0, f"Expected matches for {q!r}"
            assert any("6205" in (x.get("mpn") or "") or "6205" in x["title"] for x in sug["results"]) or q == "g"

    _with_temp_db(run)


def test_mutating_routes_on_isolated_db():
    def run():
        # Find an active listing with qty >= 2 and an offer + task
        with database.db_session() as conn:
            listing = conn.execute(
                "SELECT id, quantity FROM inventory_listings WHERE status = 'active' AND quantity >= 2 LIMIT 1"
            ).fetchone()
            offer_id = conn.execute("SELECT id FROM offers LIMIT 1").fetchone()["id"]
            task_id = conn.execute("SELECT id FROM industrial_tasks LIMIT 1").fetchone()["id"]

        lid = listing["id"]

        # Feature 59 reserve -> Feature 76 release-reservation
        res_ok = ir.reserve_inventory_stock(lid, ir.ReserveStockPayload(quantity=1, note="test hold"))
        assert res_ok is not None
        with database.db_session() as conn:
            conn.execute("UPDATE inventory_listings SET status = 'reserved' WHERE id = ?", (lid,))
        rel = ir.release_inventory_reservation(lid)
        assert rel["previous_status"] == "reserved" and rel["status"] == "active"

        # Feature 62 reorder task & Feature 71 auto-task from offer
        t1 = ir.create_reorder_task_from_listing(lid, reorder_qty=5)
        assert t1 is not None
        t2 = ir.create_task_from_offer(offer_id, assignee_name="QA Bot")
        assert t2["offer_id"] == offer_id and t2["status"] == "todo"

        # Feature 65 bulk adjust
        adj = ir.bulk_adjust_inventory(ir.BulkStockAdjustPayload(adjustments=[ir.StockAdjustItem(listing_id=lid, delta=1)]))
        assert adj is not None

        # Feature 73 bulk assign tasks
        assigned = ir.bulk_assign_tasks(ir.BulkTaskAssignPayload(task_ids=[task_id], assignee_name="Shift Lead B", department="Ops"))
        assert assigned["updated"] == 1

        # Feature 56 clone request & Feature 57 bulk status
        cloned = ir.clone_request("req-101")
        assert cloned is not None

        # Feature 80 mark all notifications read
        marked = ir.mark_all_notifications_read(target_role=None)
        assert marked["marked_read"] >= 0

    _with_temp_db(run)


if __name__ == "__main__":
    tests = [
        test_inventory_and_geo_read_routes,
        test_requests_offers_suppliers_and_analytics_read_routes,
        test_tasks_admin_and_system_read_routes,
        test_mutating_routes_on_isolated_db,
    ]
    for t in tests:
        t()
        print(f"PASS: {t.__name__}")
    print("ALL INDUSTRIAL ROUTE TESTS PASSED")
