"""Isolated integration tests for P0 #06, #07, #08:
- Buyer request preserves correct buyer_org_id (rejects unknown org IDs)
- Buyer -> seller -> admin visibility and request lifecycle
- /api/health returns release_sha and version
"""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient

from database import init_db
from main import app
from seed import seed_database


def _make_isolated_client():
    fd, path = tempfile.mkstemp(prefix="pb_test_", suffix=".db")
    os.close(fd)
    old_db = os.environ.get("PARTBRIDGE_DB")
    os.environ["PARTBRIDGE_DB"] = path
    import database

    old_path = database.DB_PATH
    database.DB_PATH = Path(path)
    init_db()
    seed_database(force=True)
    client = TestClient(app)

    def cleanup():
        database.DB_PATH = old_path
        if old_db is not None:
            os.environ["PARTBRIDGE_DB"] = old_db
        else:
            os.environ.pop("PARTBRIDGE_DB", None)
        try:
            os.remove(path)
        except OSError:
            pass

    return client, cleanup


def test_health_exposes_release_identification():
    client, cleanup = _make_isolated_client()
    try:
        res = client.get("/api/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert "version" in body
        assert "release_sha" in body
        assert body["release_sha"]
    finally:
        cleanup()


def test_create_request_preserves_buyer_org_and_rejects_invalid():
    client, cleanup = _make_isolated_client()
    try:
        orgs = client.get("/api/organisations").json()
        buyers = [o for o in orgs if o["type"] == "buyer_factory"]
        assert len(buyers) >= 1
        target_buyer = buyers[-1]

        bad = client.post(
            "/api/requests",
            json={
                "buyer_org_id": "org-does-not-exist",
                "title": "Invalid org test",
                "free_text": "Need 6205-2RS bearing",
            },
        )
        assert bad.status_code == 400

        good = client.post(
            "/api/requests",
            json={
                "buyer_org_id": target_buyer["id"],
                "title": "Workflow test SKF 6205-2RS",
                "free_text": "Need 2 pcs SKF 6205-2RS 25x52x15 mm",
                "mpn": "6205-2RS",
                "manufacturer": "SKF",
                "category": "Bearings",
                "quantity": 2,
                "urgency": "high",
                "condition_pref": "new_oem",
                "delivery_cluster": "Pune Chakan MIDC",
                "specs": {"bore_mm": 25, "outer_diameter_mm": 52, "width_mm": 15},
            },
        )
        assert good.status_code == 200
        req = good.json()
        assert req["buyer_org_id"] == target_buyer["id"]
        assert req["buyer_name"] == target_buyer["legal_name"]
        assert req["delivery_cluster"] == "Pune Chakan MIDC"

        # Buyer -> seller match -> enquiry -> admin visibility
        match_res = client.post(f"/api/requests/{req['id']}/match")
        assert match_res.status_code == 200
        mdata = match_res.json()
        assert mdata["eligible_count"] >= 1
        top = mdata["ranked"][0]

        offer_res = client.post(
            f"/api/requests/{req['id']}/offers",
            json={
                "listing_id": top["listing_id"],
                "quantity_offered": 2,
                "price_optional": top.get("unit_price") or 450,
                "lead_time_hours": 12,
                "message": "Workflow test RFQ",
            },
        )
        assert offer_res.status_code == 200
        offer = offer_res.json()

        # Supplier quote & buyer accept
        quote_res = client.patch(
            f"/api/offers/{offer['id']}",
            json={"status": "quoted", "actor_role": "supplier", "price_optional": 440},
        )
        assert quote_res.status_code == 200
        assert quote_res.json()["status"] == "quoted"

        accept_res = client.patch(
            f"/api/offers/{offer['id']}",
            json={"status": "accepted", "actor_role": "buyer"},
        )
        assert accept_res.status_code == 200
        assert accept_res.json()["status"] == "accepted"

        # Admin visibility via requests & audit endpoints
        all_reqs = client.get("/api/requests").json()
        assert any(r["id"] == req["id"] and r["buyer_org_id"] == target_buyer["id"] for r in all_reqs)
        audit_res = client.get("/api/admin/audit?limit=30")
        assert audit_res.status_code == 200
        events = audit_res.json()
        assert any(a.get("entity_id") == req["id"] for a in events)
    finally:
        cleanup()
