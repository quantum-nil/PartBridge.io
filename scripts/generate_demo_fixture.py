"""Build a bundled preview from the application's simulated industrial seed data.

Requires the backend dependencies and httpx. Uses a temporary database.
"""
import json
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

with tempfile.TemporaryDirectory() as directory:
    os.environ["PARTBRIDGE_DB"] = str(Path(directory) / "demo.db")
    from fastapi.testclient import TestClient
    from main import app

    paths = {
        "inventory": "/api/inventory",
        "requests": "/api/requests",
        "offers": "/api/offers",
        "tasks": "/api/tasks",
        "organisations": "/api/organisations",
        "audit": "/api/admin/audit?limit=40",
        "metrics": "/api/admin/metrics",
        "shipments": "/api/shipments",
        "notifications": "/api/notifications",
        "recurring": "/api/tasks/recurring",
        "workload": "/api/tasks/workload",
        "billing": "/api/billing",
        "forecast": "/api/analytics/forecast",
    }
    with TestClient(app) as client:
        fixture = {}
        for name, path in paths.items():
            response = client.get(path)
            response.raise_for_status()
            fixture[name] = response.json()
        fixture["matches"] = {}
        for request in fixture["requests"]:
            response = client.post(f"/api/requests/{request['id']}/match")
            response.raise_for_status()
            fixture["matches"][request["id"]] = response.json()
    target = ROOT / "frontend" / "src" / "lib" / "demoFixture.json"
    target.write_text(json.dumps(fixture, indent=2, ensure_ascii=False), encoding="utf-8")
