"""Tests for enterprise algorithms & reliability layers:
- Hybrid search (Okapi BM25 + Trigram Jaccard + RRF)
- Intermittent-demand forecasting (Croston, SBA, TSB)
- EOQ, Safety Stock, VED criticality-based ROP
- Multi-criteria supplier allocation optimizer
- Auth refresh token rotation, reuse detection, and revocation
- Transactional outbox idempotency & dead-letter retry lifecycle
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

import auth  # noqa: E402
import database  # noqa: E402
import forecasting  # noqa: E402
import hybrid_search  # noqa: E402
import outbox  # noqa: E402


def _with_temp_db(fn):
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_ent.db"
        shutil.copy2(src, tmp_db)
        old_path = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            return fn()
        finally:
            database.DB_PATH = old_path


def test_hybrid_search_bm25_trigram_rrf():
    docs = [
        {"id": "1", "title": "Deep Groove Ball Bearing 6205-2RS", "mpn": "6205-2RS", "aliases": "SKF 6205", "search_text": "SKF 6205-2RS deep groove ball bearing 25x52x15"},
        {"id": "2", "title": "Grundfos Mechanical Shaft Seal 28mm", "mpn": "GRF-MS28", "aliases": "pump seal", "search_text": "Grundfos GRF-MS28 boiler feed mechanical shaft seal 28mm"},
        {"id": "3", "title": "Siemens 5.5 kW Induction Motor", "mpn": "1LE1001-1CB23", "aliases": "3 phase motor", "search_text": "Siemens 5.5 kW 415V induction motor"},
    ]
    for q, expected_id in [
        ("620", "1"),
        ("6205-2RS", "1"),
        ("dee", "1"),
        ("bering", "1"),
        ("boiler seal", "2"),
        ("siemens motor", "3"),
    ]:
        res = hybrid_search.hybrid_rank(q, docs, limit=3)
        assert res["total"] >= 1, f"Expected match for {q!r}"
        assert res["results"][0]["id"] == expected_id, f"Expected {expected_id} first for {q!r}, got {res['results'][0]['id']}"
        assert res["algorithm"] == "hybrid_bm25_trigram_rrf_v1"
        assert "channels" in res["results"][0]


def test_forecasting_and_inventory_optimization():
    series = [0, 4, 0, 0, 6, 0, 0, 0, 5, 0, 3, 0]
    cr = forecasting.croston_forecast(series, alpha=0.1)
    sba = forecasting.sba_forecast(series, alpha=0.1)
    tsb = forecasting.tsb_forecast(series, alpha=0.15, beta=0.15)
    assert cr["forecast_per_period"] > 0
    assert 0 < sba["forecast_per_period"] < cr["forecast_per_period"]
    assert tsb["forecast_per_period"] > 0 and 0 < tsb["demand_probability"] < 1

    vital = forecasting.compute_inventory_policy(on_hand=2, avg_daily_demand=1.0, std_daily_demand=0.5, lead_time_days=5, unit_cost=400, criticality="vital")
    desir = forecasting.compute_inventory_policy(on_hand=2, avg_daily_demand=1.0, std_daily_demand=0.5, lead_time_days=5, unit_cost=400, criticality="desirable")
    assert vital["safety_stock"] >= desir["safety_stock"]
    assert vital["needs_reorder"] is True and vital["eoq"] >= 1


def test_supplier_allocation_optimizer():
    offers = [
        {"id": "o1", "supplier_org_id": "s1", "supplier_name": "Alpha", "quantity_offered": 3, "price_optional": 400, "lead_time_hours": 6, "response_reliability": 0.95, "verification_status": "verified"},
        {"id": "o2", "supplier_org_id": "s2", "supplier_name": "Beta", "quantity_offered": 5, "price_optional": 520, "lead_time_hours": 24, "response_reliability": 0.70, "verification_status": "pending"},
    ]
    plan = forecasting.optimize_supplier_allocation(required_qty=5, offers=offers)
    assert plan["fully_satisfied"] is True
    assert plan["allocated_qty"] == 5
    assert plan["allocations"][0]["supplier_name"] == "Alpha"
    assert plan["allocations"][0]["allocated_qty"] == 3
    assert plan["allocations"][1]["allocated_qty"] == 2


def test_auth_refresh_rotation_revocation_and_tenant_guard():
    def run():
        with database.db_session() as conn:
            ses = auth.issue_refresh_session(conn, user_id="usr-1", role="buyer", org_id="org-buy-1", user_agent="pytest")
            raw1 = ses["refresh_token"]
            rotated = auth.rotate_refresh_session(conn, raw1)
            assert rotated["access_token"] and rotated["refresh_token"] != raw1

            # Reusing revoked token must fail and terminate sessions
            try:
                auth.rotate_refresh_session(conn, raw1)
                raise AssertionError("Expected 401 on reused refresh token")
            except Exception as exc:
                assert getattr(exc, "status_code", None) == 401

            ses2 = auth.issue_refresh_session(conn, user_id="usr-1", role="buyer", org_id="org-buy-1")
            assert auth.revoke_refresh_session(conn, ses2["refresh_token"]) is True
            assert auth.revoke_refresh_session(conn, ses2["refresh_token"]) is False

        # Tenant isolation check when enforced
        old_env = os.environ.get("PARTBRIDGE_ENFORCE_AUTH")
        os.environ["PARTBRIDGE_ENFORCE_AUTH"] = "true"
        try:
            auth.require_tenant_access({"role": "buyer", "org_id": "org-a"}, "org-a")
            auth.require_tenant_access({"role": "admin", "org_id": "org-admin"}, "org-b")
            try:
                auth.require_tenant_access({"role": "buyer", "org_id": "org-a"}, "org-b")
                raise AssertionError("Expected 403 cross-tenant denial")
            except Exception as exc:
                assert getattr(exc, "status_code", None) == 403
        finally:
            if old_env is None:
                os.environ.pop("PARTBRIDGE_ENFORCE_AUTH", None)
            else:
                os.environ["PARTBRIDGE_ENFORCE_AUTH"] = old_env

    _with_temp_db(run)


def test_transactional_outbox_idempotency_and_dead_letter():
    def run():
        with database.db_session() as conn:
            id1 = outbox.enqueue_event(conn, "rfq.created", "request", "req-99", {"qty": 4}, idempotency_key="rfq-99-v1")
            id2 = outbox.enqueue_event(conn, "rfq.created", "request", "req-99", {"qty": 4}, idempotency_key="rfq-99-v1")
            assert id1 == id2

            pending = outbox.fetch_pending_events(conn, limit=10)
            assert any(e["id"] == id1 for e in pending)

            outbox.mark_event_delivered(conn, id1)
            assert all(e["id"] != id1 for e in outbox.fetch_pending_events(conn, limit=10))

            id3 = outbox.enqueue_event(conn, "webhook.alert", "offer", "off-1", {"ok": False}, idempotency_key="off-1-wh")
            status = "retry"
            for _ in range(5):
                status = outbox.mark_event_failed(conn, id3, "HTTP 503")
            assert status == "dead_letter"

    _with_temp_db(run)


if __name__ == "__main__":
    for fn in [
        test_hybrid_search_bm25_trigram_rrf,
        test_forecasting_and_inventory_optimization,
        test_supplier_allocation_optimizer,
        test_auth_refresh_rotation_revocation_and_tenant_guard,
        test_transactional_outbox_idempotency_and_dead_letter,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL ENTERPRISE ALGORITHM TESTS PASSED")
