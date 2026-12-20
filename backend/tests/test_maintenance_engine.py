"""End-to-end tests for Maintenance-Linked Procurement Engine (Prompt 07)."""

from __future__ import annotations

import shutil
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import database  # noqa: E402
import maintenance_engine as me  # noqa: E402


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_maint.db"
        shutil.copy2(src, tmp_db)
        old = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old


def test_end_to_end_work_order_shortage_to_rfq_and_completion():
    def run():
        with database.db_session() as conn:
            asset = me.create_asset(conn, "org-buyer-1", "CONV-02", "Conveyor Line 2 Drive", site="MIDC Hingna", criticality="vital")
            bom = me.link_approved_part_to_asset(conn, asset["id"], "part-6205", mpn="6205-2RS", required_qty=2, approval_status="oem_approved")
            assert bom["approval_status"] == "oem_approved"

            # Request huge qty to trigger real shortage vs live stock
            wo = me.create_work_order(
                conn,
                org_id="org-buyer-1",
                asset_id=asset["id"],
                title="Replace seized drive bearing",
                wo_type="emergency",
                priority="critical",
                failure_code="BRG-SEIZ",
                required_part_id="part-6205",
                required_qty=500,
            )
            assert wo["status"] == "open" and wo["sla_due_at"]

            proc = me.trigger_work_order_procurement(conn, wo["id"], created_by="tech-1")
            assert proc["rfq_created"] is True
            assert proc["shortage_qty"] > 0
            assert proc["work_order_status"] == "awaiting_parts"

            done = me.complete_work_order(conn, wo["id"], downtime_minutes=120, repair_minutes=45)
            assert done["status"] == "completed"

            # Add second failure so MTTR & MTBF activate honestly
            wo2 = me.create_work_order(conn, "org-buyer-1", asset["id"], "Bearing play detected", wo_type="corrective", priority="high", failure_code="BRG-WEAR")
            me.complete_work_order(conn, wo2["id"], downtime_minutes=60, repair_minutes=30)

            analytics = me.compute_maintenance_analytics(conn)
            assert analytics["total_assets"] == 1
            assert analytics["total_work_orders"] == 2
            assert analytics["failure_codes"]["BRG-SEIZ"] == 1
            assert analytics["mttr_minutes"] == 37.5
            assert analytics["mtbf_hours"] is not None

    _with_temp_db(run)


if __name__ == "__main__":
    test_end_to_end_work_order_shortage_to_rfq_and_completion()
    print("PASS: test_end_to_end_work_order_shortage_to_rfq_and_completion")
    print("ALL MAINTENANCE ENGINE TESTS PASSED")
