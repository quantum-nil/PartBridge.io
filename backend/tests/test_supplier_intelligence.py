"""Tests for PartBridge Supplier Intelligence & Discovery Engine (Prompt 05)."""

from __future__ import annotations

import shutil
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import database  # noqa: E402
import supplier_intelligence as si  # noqa: E402


def test_bayesian_smoothing_separates_confidence_from_score():
    # A supplier with 1/1 (100%) should NOT dominate prior heavily, and confidence stays low
    small_sample = si.bayesian_smooth(1.0, sample_size=1, prior_mean=0.72, prior_strength=5.0)
    large_sample = si.bayesian_smooth(0.95, sample_size=40, prior_mean=0.72, prior_strength=5.0)
    assert small_sample < large_sample
    assert si.sample_confidence(1) < si.sample_confidence(40)


def test_duplicate_supplier_detection_auditable_no_automerge():
    orgs = [
        {"id": "s1", "legal_name": "Deccan Bearings Pvt. Ltd.", "gst_code": "27AAACD3456H1Z9", "cluster": "MIDC Hingna"},
        {"id": "s2", "legal_name": "Deccan Bearings Private Limited", "gst_code": "27AAACD3456H1Z9", "cluster": "MIDC Hingna"},
        {"id": "s3", "legal_name": "Unique Motors LLP", "gst_code": "27AAACU9999K1Z1", "cluster": "Wadi Estate"},
    ]
    clusters = si.detect_duplicate_suppliers(orgs)
    assert len(clusters) == 1
    assert clusters[0]["auto_merged"] is False
    assert {m["id"] for m in clusters[0]["members"]} == {"s1", "s2"}


def test_hard_eligibility_filters_before_ranking():
    suppliers = [
        {"id": "v1", "legal_name": "Verified Supplier", "verification_status": "verified", "cluster": "MIDC Hingna", "response_reliability": 0.9, "median_response_mins": 15, "gst_code": "27AAA1"},
        {"id": "u1", "legal_name": "Pending Supplier", "verification_status": "pending", "cluster": "Wadi Estate", "response_reliability": 0.95, "median_response_mins": 10, "gst_code": "27AAA2"},
        {"id": "s1", "legal_name": "Suspended Supplier", "verification_status": "suspended", "cluster": "MIDC Hingna", "response_reliability": 0.99, "median_response_mins": 5, "gst_code": "27AAA3"},
    ]
    scorecards = {s["id"]: si.compute_supplier_reliability(s, [], []) for s in suppliers}
    res = si.recommend_suppliers_for_rfq(
        target_req={"id": "req-x", "category": "Bearings", "mpn": "6205-2RS"},
        suppliers=suppliers,
        scorecards=scorecards,
        historical_requests=[],
        historical_offers=[],
        listings=[],
        require_verified=True,
    )
    elig_ids = [r["org_id"] for r in res["recommendations"]]
    excl_ids = [e["org_id"] for e in res["excluded"]]
    assert elig_ids == ["v1"]
    assert set(excl_ids) == {"u1", "s1"}


def test_verification_and_feedback_persistence():
    src = BACKEND_DIR / "partbridge.db"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_db = Path(tmp) / "test_si.db"
        shutil.copy2(src, tmp_db)
        old = database.DB_PATH
        database.DB_PATH = tmp_db
        try:
            with database.db_session() as conn:
                si.ensure_supplier_intel_tables(conn)
                conn.execute(
                    "INSERT INTO supplier_recommendation_feedback (id, request_id, supplier_org_id, decision, reason, model_version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    ("srf-1", "req-101", "org-sup-1", "accepted", "Fastest delivery", si.MODEL_VERSION, si._now_iso()),
                )
                cnt = conn.execute("SELECT COUNT(*) FROM supplier_recommendation_feedback").fetchone()[0]
                assert cnt == 1
        finally:
            database.DB_PATH = old


if __name__ == "__main__":
    for fn in [
        test_bayesian_smoothing_separates_confidence_from_score,
        test_duplicate_supplier_detection_auditable_no_automerge,
        test_hard_eligibility_filters_before_ranking,
        test_verification_and_feedback_persistence,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL SUPPLIER INTELLIGENCE TESTS PASSED")
