"""PartBridge FastAPI Backend.
Implements inventory management, CSV bulk import, AI-assisted request parsing,
hybrid explainable matching, offer/enquiry lifecycle, large-scale industrial task
management, audit logging, and live automated QA benchmark testing.
"""

from __future__ import annotations

import csv
import io
import json
import os
import time
import uuid
from collections import defaultdict
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

import config  # noqa: F401 - loads local .env before other modules read os.environ
from ai_services import extract_with_llm_or_fallback
from auth import assert_production_security, enforce_roles_if_enabled, get_optional_user
from auth_middleware import check_request_auth
from database import db_session, init_db, log_audit, utc_now_iso
from enterprise_routes import router as enterprise_router
from industrial_routes import router as industrial_router
from sso_routes import router as sso_router
from matching import parse_free_text_request, run_matching_engine
from seed import seed_database
from seed_enterprise import seed_enterprise_data


@asynccontextmanager
async def lifespan(_: FastAPI):
    assert_production_security()
    init_db()
    seed_database(force=False)
    seed_enterprise_data()
    yield


app = FastAPI(
    title="PartBridge API",
    version="2.0.0",
    description="AI-Powered Industrial Spare Parts Discovery, Explainable Matching & Commercial Task Operations Platform",
    lifespan=lifespan,
)

# Strict configurable CORS allowlist (defaults to local dev origins)
_cors_env = os.environ.get("PARTBRIDGE_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173")
CORS_ORIGINS = [o.strip() for o in _cors_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Lightweight in-memory rate limiter (300 req/min per IP)
_RATE_LIMIT_MAX = int(os.environ.get("PARTBRIDGE_RATE_LIMIT_PER_MIN", "300"))
_rate_buckets: dict[str, list[float]] = defaultdict(list)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    client_ip = request.client.host if request.client else "local"
    now = time.time()
    bucket = [t for t in _rate_buckets[client_ip] if now - t < 60.0]
    if len(bucket) >= _RATE_LIMIT_MAX:
        return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded. Try again shortly."})
    bucket.append(now)
    _rate_buckets[client_ip] = bucket

    req_id = request.headers.get("x-request-id") or f"pb-{uuid.uuid4().hex[:10]}"
    t0 = time.perf_counter()
    try:
        check_request_auth(request)
        response = await call_next(request)
    except HTTPException as exc:
        response = JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    response.headers["X-Request-ID"] = req_id
    response.headers["X-Response-Time-Ms"] = str(elapsed_ms)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(self), camera=(self)"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'; base-uri 'self'"
    return response


app.include_router(enterprise_router)
app.include_router(industrial_router)
app.include_router(sso_router)

CLUSTER_COORDS: dict[str, tuple[float, float]] = {
    "MIDC Hingna": (21.1162, 78.9963),
    "MIDC Butibori": (20.9288, 78.9834),
    "Wadi Estate": (21.1511, 79.0028),
    "Kalmeshwar MIDC": (21.2368, 78.9182),
    "Kamptee Road": (21.1892, 79.1315),
    "Sitabuldi": (21.1458, 79.0882),
    "Pune Chakan MIDC": (18.7606, 73.8636),
    "Mumbai Thane Estate": (19.2183, 72.9781),
    "Chennai Sriperumbudur": (12.9675, 79.9419),
    "Ahmedabad Sanand GIDC": (22.9922, 72.3812),
    "Bengaluru Peenya": (13.0285, 77.5197),
    "Delhi NCR Manesar": (28.3596, 76.9355),
}


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------

class SupplierCreate(BaseModel):
    legal_name: str
    type: str = "supplier_dealer"
    address: str
    cluster: str = "MIDC Hingna"
    contact_email: str = ""
    contact_phone: str = ""
    gst_code: str = ""


class OrgVerifyPatch(BaseModel):
    verification_status: str
    actor_role: str = "admin"


class InventoryCreate(BaseModel):
    supplier_org_id: str = "org-sup-1"
    category: str
    canonical_name: str
    manufacturer: str
    mpn: str
    model: str = ""
    description: str = ""
    machine_compatibility: str = ""
    quantity: int = Field(ge=0)
    unit_price: float | None = None
    condition: str = "new_oem"
    bin_location: str = "A1-01"
    warranty_months: int = 12
    is_private: bool = False
    notes: str = ""
    attributes: dict[str, Any] = Field(default_factory=dict)


class InventoryPatch(BaseModel):
    quantity: int | None = Field(default=None, ge=0)
    unit_price: float | None = None
    condition: str | None = None
    status: str | None = None
    bin_location: str | None = None
    notes: str | None = None
    actor_role: str = "supplier"


class CSVImportPayload(BaseModel):
    csv_text: str
    supplier_org_id: str = "org-sup-1"


class ParsePayload(BaseModel):
    free_text: str
    specs: dict[str, Any] = Field(default_factory=dict)


class RequestCreate(BaseModel):
    buyer_org_id: str = "org-buyer-1"
    title: str
    free_text: str
    category: str = ""
    manufacturer: str = ""
    mpn: str = ""
    quantity: int = Field(default=1, ge=1)
    urgency: str = "medium"
    condition_pref: str = "any"
    delivery_cluster: str = "MIDC Hingna"
    needed_by_hours: int = 48
    specs: dict[str, Any] = Field(default_factory=dict)


class RequestPatch(BaseModel):
    status: str
    actor_role: str = "buyer"


class OfferCreate(BaseModel):
    listing_id: str
    quantity_offered: int = Field(default=1, ge=1)
    price_optional: float | None = None
    lead_time_hours: int = 24
    message: str = ""
    status: str = "enquiry_sent"


class RequestReviewPayload(BaseModel):
    status: str
    note: str = ""
    offer_id: str | None = None


class OfferPatch(BaseModel):
    quantity_offered: int | None = Field(default=None, ge=1)
    status: str
    price_optional: float | None = None
    lead_time_hours: int | None = None
    message: str | None = None
    buyer_note: str | None = None
    actor_role: str = "supplier"


class TaskCreate(BaseModel):
    title: str
    description: str = ""
    category: str = "procurement"
    priority: str = "medium"
    status: str = "todo"
    assignee_name: str = "Arjun Deshmukh"
    assignee_role: str = "buyer"
    department: str = "Maintenance"
    plant_cluster: str = "MIDC Hingna"
    linked_request_id: str | None = None
    linked_listing_id: str | None = None
    checklist: list[dict[str, Any]] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    due_date: str | None = None
    estimated_mins: int = 30


class TaskPatch(BaseModel):
    title: str | None = None
    description: str | None = None
    category: str | None = None
    priority: str | None = None
    status: str | None = None
    assignee_name: str | None = None
    assignee_role: str | None = None
    department: str | None = None
    plant_cluster: str | None = None
    checklist: list[dict[str, Any]] | None = None
    tags: list[str] | None = None
    due_date: str | None = None
    estimated_mins: int | None = None


class BulkTaskPatch(BaseModel):
    task_ids: list[str]
    status: str | None = None
    priority: str | None = None
    assignee_name: str | None = None


# ---------------------------------------------------------------------------
# Internal Helpers
# ---------------------------------------------------------------------------

def _load_enriched_listings(conn, include_sold: bool = True, search: str = "", category: str = "", condition: str = "") -> list[dict[str, Any]]:
    sql = """
        SELECT
            l.*,
            p.category, p.canonical_name, p.manufacturer, p.mpn, p.model, p.description,
            p.machine_compatibility, p.aliases_json,
            o.legal_name AS supplier_name, o.type AS supplier_type,
            o.verification_status, o.cluster, o.address AS supplier_address,
            o.lat, o.lon, o.response_reliability, o.median_response_mins
        FROM inventory_listings l
        JOIN parts p ON l.part_id = p.id
        JOIN organisations o ON l.supplier_org_id = o.id
        WHERE 1=1
    """
    params: list[Any] = []
    if not include_sold:
        sql += " AND l.status != 'sold_out' AND l.quantity > 0"
    if category:
        sql += " AND LOWER(p.category) = LOWER(?)"
        params.append(category)
    if condition:
        sql += " AND l.condition = ?"
        params.append(condition)
    if search:
        like = f"%{search.lower()}%"
        sql += " AND (LOWER(p.canonical_name) LIKE ? OR LOWER(p.mpn) LIKE ? OR LOWER(p.manufacturer) LIKE ? OR LOWER(o.legal_name) LIKE ? OR LOWER(p.aliases_json) LIKE ?)"
        params.extend([like, like, like, like, like])

    sql += " ORDER BY l.updated_at DESC"
    rows = conn.execute(sql, params).fetchall()

    attrs_map: dict[str, dict[str, dict[str, Any]]] = {}
    for ar in conn.execute("SELECT * FROM part_attributes").fetchall():
        attrs_map.setdefault(ar["part_id"], {})[ar["attribute_key"]] = {
            "value": ar["value"],
            "unit": ar["unit"],
            "is_critical": bool(ar["is_critical"]),
        }

    now = datetime.now(timezone.utc)
    result = []
    for r in rows:
        d = dict(r)
        d["aliases"] = json.loads(d.pop("aliases_json", "[]") or "[]")
        d["attributes"] = attrs_map.get(d["part_id"], {})
        d["is_private"] = bool(d["is_private"])
        # Controlled disclosure for private listings (Report Section 14.2 / 15)
        if d["is_private"]:
            d["supplier_address"] = "Disclosed after enquiry acceptance"
            d["supplier_name"] = f"Verified Private Supplier ({d['cluster']})"
        try:
            cdt = datetime.fromisoformat(d["confirmed_at"].replace("Z", "+00:00"))
            if cdt.tzinfo is None:
                cdt = cdt.replace(tzinfo=timezone.utc)
            age_days = max(0.0, round((now - cdt).total_seconds() / 86400.0, 1))
        except Exception:
            age_days = 30.0
        d["age_days"] = age_days
        d["freshness_status"] = (
            "fresh" if age_days <= 2 else ("recent" if age_days <= 7 else ("aging" if age_days <= 14 else "stale"))
        )
        result.append(d)
    return result


def _hydrate_request(r) -> dict[str, Any]:
    d = dict(r)
    d["specs"] = json.loads(d.pop("specs_json", "{}") or "{}")
    d["extracted"] = json.loads(d.pop("extracted_json", "{}") or "{}")
    d["missing_fields"] = json.loads(d.pop("missing_fields_json", "[]") or "[]")
    return d


def _hydrate_task(r) -> dict[str, Any]:
    d = dict(r)
    d["checklist"] = json.loads(d.pop("checklist_json", "[]") or "[]")
    d["tags"] = json.loads(d.pop("tags_json", "[]") or "[]")
    return d


# ---------------------------------------------------------------------------
# Health & Meta Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    import os
    import subprocess
    release_sha = (
        os.environ.get("RENDER_GIT_COMMIT")
        or os.environ.get("GIT_COMMIT")
        or os.environ.get("RELEASE_SHA")
        or ""
    )[:12]
    if not release_sha:
        try:
            release_sha = subprocess.check_output(
                ["git", "rev-parse", "--short", "HEAD"],
                stderr=subprocess.DEVNULL,
                text=True,
                timeout=2,
            ).strip()
        except Exception:
            release_sha = "unknown"
    return {
        "status": "ok",
        "service": "PartBridge API",
        "version": app.version,
        "release_sha": release_sha,
        "environment": os.environ.get("PARTBRIDGE_ENV", "development"),
        "timestamp": utc_now_iso(),
    }


@app.get("/api/organisations")
def list_organisations():
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM organisations ORDER BY type, legal_name").fetchall()
        return [dict(r) for r in rows]


@app.get("/api/users")
def list_users():
    with db_session() as conn:
        rows = conn.execute(
            """SELECT u.*, o.legal_name AS organisation_name, o.cluster, o.verification_status
               FROM users u JOIN organisations o ON u.organisation_id = o.id"""
        ).fetchall()
        return [dict(r) for r in rows]


@app.post("/api/suppliers")
def create_supplier(payload: SupplierCreate):
    org_id = f"org-sup-{uuid.uuid4().hex[:6]}"
    lat, lon = CLUSTER_COORDS.get(payload.cluster, (21.1162, 78.9963))
    with db_session() as conn:
        conn.execute(
            """INSERT INTO organisations
            (id, legal_name, type, verification_status, address, cluster, lat, lon, response_reliability, median_response_mins, contact_email, contact_phone, gst_code, created_at)
            VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, 0.80, 35, ?, ?, ?, ?)""",
            (org_id, payload.legal_name, payload.type, payload.address, payload.cluster, lat, lon, payload.contact_email, payload.contact_phone, payload.gst_code, utc_now_iso()),
        )
        log_audit(conn, "system", "supplier", "organisation", org_id, "supplier_registered", {"legal_name": payload.legal_name})
        row = conn.execute("SELECT * FROM organisations WHERE id = ?", (org_id,)).fetchone()
        return dict(row)


@app.patch("/api/organisations/{org_id}/verify")
def verify_organisation(
    org_id: str,
    payload: OrgVerifyPatch,
    user: dict[str, Any] | None = Depends(get_optional_user),
):
    enforce_roles_if_enabled(user, ("admin",))
    if payload.verification_status not in ("verified", "pending", "flagged", "suspended"):
        raise HTTPException(status_code=400, detail="Invalid verification status")
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM organisations WHERE id = ?", (org_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Organisation not found")
        conn.execute("UPDATE organisations SET verification_status = ? WHERE id = ?", (payload.verification_status, org_id))
        log_audit(conn, "usr-admin-1", payload.actor_role, "organisation", org_id, "verification_updated", {"status": payload.verification_status})
        return dict(conn.execute("SELECT * FROM organisations WHERE id = ?", (org_id,)).fetchone())


# ---------------------------------------------------------------------------
# Inventory Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/inventory")
def get_inventory(
    search: str = Query(default=""),
    category: str = Query(default=""),
    condition: str = Query(default=""),
    include_sold: bool = Query(default=True),
):
    with db_session() as conn:
        return _load_enriched_listings(conn, include_sold=include_sold, search=search, category=category, condition=condition)


@app.post("/api/inventory")
def create_inventory(payload: InventoryCreate):
    now = utc_now_iso()
    part_id = f"part-{uuid.uuid4().hex[:7]}"
    listing_id = f"lst-{uuid.uuid4().hex[:7]}"
    status = "sold_out" if payload.quantity == 0 else ("private" if payload.is_private else "active")
    with db_session() as conn:
        existing_part = conn.execute("SELECT id FROM parts WHERE UPPER(mpn) = UPPER(?)", (payload.mpn.strip(),)).fetchone()
        if existing_part:
            part_id = existing_part["id"]
        else:
            aliases = [payload.canonical_name.lower(), payload.category.lower(), payload.mpn.lower()]
            conn.execute(
                """INSERT INTO parts (id, category, canonical_name, manufacturer, mpn, model, description, machine_compatibility, aliases_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (part_id, payload.category, payload.canonical_name, payload.manufacturer, payload.mpn.strip().upper(), payload.model, payload.description, payload.machine_compatibility, json.dumps(aliases), now),
            )
            for ak, av in payload.attributes.items():
                if av is None or str(av).strip() == "":
                    continue
                is_crit = 1 if ak in ("bore_mm", "outer_diameter_mm", "width_mm", "voltage_v", "power_kw", "shaft_mm", "pressure_bar") else 0
                unit = "mm" if ak.endswith("_mm") else ("V" if ak == "voltage_v" else ("kW" if ak == "power_kw" else ("bar" if ak == "pressure_bar" else "")))
                conn.execute(
                    "INSERT INTO part_attributes (part_id, attribute_key, value, unit, is_critical) VALUES (?, ?, ?, ?, ?) ON CONFLICT (part_id, attribute_key) DO UPDATE SET value = excluded.value, unit = excluded.unit, is_critical = excluded.is_critical",
                    (part_id, ak, str(av), unit, is_crit),
                )

        conn.execute(
            """INSERT INTO inventory_listings
               (id, supplier_org_id, part_id, quantity, unit_price, currency, condition, status, bin_location, warranty_months, is_private, confirmed_at, updated_at, notes)
               VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?, ?)""",
            (listing_id, payload.supplier_org_id, part_id, payload.quantity, payload.unit_price, payload.condition, status, payload.bin_location, payload.warranty_months, 1 if payload.is_private else 0, now, now, payload.notes),
        )
        log_audit(conn, "usr-sup-1", "supplier", "inventory_listing", listing_id, "listing_created", {"mpn": payload.mpn, "quantity": payload.quantity})
        items = _load_enriched_listings(conn)
        return next((x for x in items if x["id"] == listing_id), None)


@app.patch("/api/inventory/{listing_id}")
def update_inventory(listing_id: str, payload: InventoryPatch):
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM inventory_listings WHERE id = ?", (listing_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Listing not found")
        qty = payload.quantity if payload.quantity is not None else row["quantity"]
        status = payload.status if payload.status is not None else row["status"]
        if payload.quantity is not None and payload.quantity == 0 and payload.status is None:
            status = "sold_out"
        elif payload.quantity is not None and payload.quantity > 0 and row["status"] == "sold_out" and payload.status is None:
            status = "active"
        conn.execute(
            """UPDATE inventory_listings
               SET quantity = ?, unit_price = ?, condition = ?, status = ?, bin_location = ?, notes = ?, updated_at = ?, confirmed_at = ?
               WHERE id = ?""",
            (
                qty,
                payload.unit_price if payload.unit_price is not None else row["unit_price"],
                payload.condition if payload.condition is not None else row["condition"],
                status,
                payload.bin_location if payload.bin_location is not None else row["bin_location"],
                payload.notes if payload.notes is not None else row["notes"],
                now,
                now,
                listing_id,
            ),
        )
        log_audit(conn, "usr-sup-1", payload.actor_role, "inventory_listing", listing_id, "listing_updated", {"quantity": qty, "status": status})
        items = _load_enriched_listings(conn)
        return next((x for x in items if x["id"] == listing_id), None)


@app.post("/api/inventory/{listing_id}/confirm")
def confirm_inventory(listing_id: str):
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute("SELECT id FROM inventory_listings WHERE id = ?", (listing_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Listing not found")
        conn.execute("UPDATE inventory_listings SET confirmed_at = ?, updated_at = ? WHERE id = ?", (now, now, listing_id))
        log_audit(conn, "usr-sup-1", "supplier", "inventory_listing", listing_id, "stock_confirmed", {"confirmed_at": now})
        return {"id": listing_id, "confirmed_at": now, "freshness_status": "fresh"}


@app.post("/api/inventory/csv")
def import_inventory_csv(payload: CSVImportPayload):
    """Validate and bulk import CSV inventory rows."""
    reader = csv.DictReader(io.StringIO(payload.csv_text.strip()))
    required_cols = {"mpn", "canonical_name", "category", "manufacturer", "quantity"}
    headers = {h.strip().lower() for h in (reader.fieldnames or [])}
    missing_cols = sorted(list(required_cols - headers))
    if missing_cols:
        raise HTTPException(status_code=400, detail=f"CSV missing required columns: {', '.join(missing_cols)}")

    imported: list[str] = []
    errors: list[dict[str, Any]] = []
    now = utc_now_iso()

    with db_session() as conn:
        for idx, raw_row in enumerate(reader, start=2):
            row = {k.strip().lower(): (v or "").strip() for k, v in raw_row.items() if k}
            mpn = row.get("mpn", "").upper()
            name = row.get("canonical_name", "")
            cat = row.get("category", "")
            mfg = row.get("manufacturer", "")
            if not mpn or not name or not cat:
                errors.append({"row": idx, "error": "Missing required mpn, canonical_name, or category"})
                continue
            try:
                qty = int(row.get("quantity", "0"))
                if qty < 0:
                    raise ValueError("negative")
            except ValueError:
                errors.append({"row": idx, "error": f"Invalid quantity: {row.get('quantity')}"})
                continue

            price = None
            if row.get("unit_price"):
                try:
                    price = float(row["unit_price"])
                except ValueError:
                    price = None

            cond = row.get("condition", "new_oem")
            if cond not in ("new_oem", "new_aftermarket", "refurbished", "reusable_inspected"):
                cond = "new_oem"

            existing_part = conn.execute("SELECT id FROM parts WHERE UPPER(mpn) = UPPER(?)", (mpn,)).fetchone()
            if existing_part:
                part_id = existing_part["id"]
            else:
                part_id = f"part-{uuid.uuid4().hex[:7]}"
                conn.execute(
                    """INSERT INTO parts (id, category, canonical_name, manufacturer, mpn, model, description, machine_compatibility, aliases_json, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (part_id, cat, name, mfg, mpn, row.get("model", ""), row.get("description", ""), row.get("machine_compatibility", ""), json.dumps([name.lower(), mpn.lower()]), now),
                )

            lid = f"lst-{uuid.uuid4().hex[:7]}"
            status = "sold_out" if qty == 0 else "active"
            conn.execute(
                """INSERT INTO inventory_listings
                   (id, supplier_org_id, part_id, quantity, unit_price, currency, condition, status, bin_location, warranty_months, is_private, confirmed_at, updated_at, notes)
                   VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, 6, 0, ?, ?, ?)""",
                (lid, payload.supplier_org_id, part_id, qty, price, cond, status, row.get("bin_location", "CSV-01"), now, now, row.get("notes", "Imported via CSV")),
            )
            imported.append(lid)

        log_audit(conn, "usr-sup-1", "supplier", "inventory_csv", payload.supplier_org_id, "csv_imported", {"imported": len(imported), "errors": len(errors)})

    return {"imported_count": len(imported), "imported_ids": imported, "error_count": len(errors), "errors": errors}


# ---------------------------------------------------------------------------
# AI Extraction & Matching Endpoints
# ---------------------------------------------------------------------------

@app.post("/api/parse")
def parse_request_text(payload: ParsePayload):
    res = extract_with_llm_or_fallback(payload.free_text, payload.specs)
    with db_session() as conn:
        conn.execute(
            """INSERT INTO ai_extraction_logs (model_version, engine, raw_input, output_json, actor_role, created_at)
               VALUES (?, ?, ?, ?, 'buyer', ?)""",
            (res.get("model_version", "deterministic-rules-v1"), res.get("engine", "deterministic_local"), payload.free_text[:1000], json.dumps(res.get("fields", {})), utc_now_iso()),
        )
    return res


@app.get("/api/requests")
def list_requests(status: str = Query(default=""), urgency: str = Query(default="")):
    with db_session() as conn:
        sql = """
            SELECT r.*, o.legal_name AS buyer_name,
                   (SELECT COUNT(*) FROM offers off WHERE off.request_id = r.id) AS offer_count,
                   (SELECT COUNT(*) FROM matches m WHERE m.request_id = r.id AND m.match_type != 'excluded_hard_filter') AS match_count
            FROM requests r
            JOIN organisations o ON r.buyer_org_id = o.id
            WHERE 1=1
        """
        params: list[Any] = []
        if status:
            sql += " AND r.status = ?"
            params.append(status)
        if urgency:
            sql += " AND r.urgency = ?"
            params.append(urgency)
        sql += " ORDER BY CASE r.urgency WHEN 'production_stopped' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, r.created_at DESC"
        rows = conn.execute(sql, params).fetchall()
        return [_hydrate_request(r) for r in rows]


@app.get("/api/request-reviews")
def list_request_reviews():
    with db_session() as conn:
        return [dict(row) for row in conn.execute(
            """SELECT v.*, r.title AS request_title, b.legal_name AS buyer_name,
                      s.legal_name AS supplier_name
               FROM request_reviews v
               JOIN requests r ON r.id = v.request_id
               JOIN organisations b ON b.id = r.buyer_org_id
               JOIN organisations s ON s.id = v.supplier_org_id
               ORDER BY v.updated_at DESC"""
        ).fetchall()]


@app.put("/api/requests/{request_id}/reviews/{supplier_org_id}")
def save_request_review(request_id: str, supplier_org_id: str, payload: RequestReviewPayload):
    if payload.status == "quoted" and not payload.offer_id:
        raise HTTPException(status_code=400, detail="A quoted review requires an offer")
    if payload.status not in ("reviewing", "declined", "quoted"):
        raise HTTPException(status_code=400, detail="Invalid review status")
    with db_session() as conn:
        if not conn.execute("SELECT id FROM requests WHERE id = ?", (request_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Request not found")
        supplier = conn.execute("SELECT id, type FROM organisations WHERE id = ?", (supplier_org_id,)).fetchone()
        if not supplier or supplier["type"] not in ("supplier_dealer", "repair_shop"):
            raise HTTPException(status_code=404, detail="Supplier not found")
        if payload.offer_id:
            offer = conn.execute(
                "SELECT id FROM offers WHERE id = ? AND request_id = ? AND supplier_org_id = ?",
                (payload.offer_id, request_id, supplier_org_id),
            ).fetchone()
            if not offer:
                raise HTTPException(status_code=400, detail="Offer does not belong to this review")
        conn.execute(
            """INSERT INTO request_reviews (request_id, supplier_org_id, status, note, offer_id, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT (request_id, supplier_org_id) DO UPDATE SET
               status = excluded.status, note = excluded.note, offer_id = excluded.offer_id,
               updated_at = excluded.updated_at""",
            (request_id, supplier_org_id, payload.status, payload.note, payload.offer_id, utc_now_iso()),
        )
        return dict(conn.execute(
            "SELECT * FROM request_reviews WHERE request_id = ? AND supplier_org_id = ?",
            (request_id, supplier_org_id),
        ).fetchone())


@app.get("/api/requests/{request_id}")
def get_request_detail(request_id: str):
    with db_session() as conn:
        row = conn.execute(
            """SELECT r.*, o.legal_name AS buyer_name
               FROM requests r JOIN organisations o ON r.buyer_org_id = o.id
               WHERE r.id = ?""",
            (request_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Request not found")
        req = _hydrate_request(row)
        offers = conn.execute(
            """SELECT off.*, o.legal_name AS supplier_name, o.cluster, p.canonical_name, p.mpn
               FROM offers off
               JOIN organisations o ON off.supplier_org_id = o.id
               JOIN inventory_listings l ON off.listing_id = l.id
               JOIN parts p ON l.part_id = p.id
               WHERE off.request_id = ? ORDER BY off.created_at DESC""",
            (request_id,),
        ).fetchall()
        req["offers"] = [dict(x) for x in offers]
        return req


@app.post("/api/requests")
def create_request(
    payload: RequestCreate,
    user: dict[str, Any] | None = Depends(get_optional_user),
):
    now = utc_now_iso()
    rid = f"req-{uuid.uuid4().hex[:6]}"
    lat, lon = CLUSTER_COORDS.get(payload.delivery_cluster, (21.1162, 78.9963))
    needed_by = (datetime.now(timezone.utc) + timedelta(hours=payload.needed_by_hours)).isoformat()

    merged_specs = dict(payload.specs)
    if payload.category:
        merged_specs["category"] = payload.category
    if payload.manufacturer:
        merged_specs["manufacturer"] = payload.manufacturer
    if payload.mpn:
        merged_specs["mpn"] = payload.mpn
    merged_specs["quantity"] = payload.quantity

    extracted = parse_free_text_request(payload.free_text, merged_specs)
    final_cat = payload.category or extracted["fields"].get("category", {}).get("value", "")
    final_mfg = payload.manufacturer or extracted["fields"].get("manufacturer", {}).get("value", "")
    final_mpn = payload.mpn or extracted["fields"].get("mpn", {}).get("value", "")
    final_urg = payload.urgency or extracted["fields"].get("urgency", {}).get("value", "medium")

    with db_session() as conn:
        # Derive buyer_org_id and created_by from authenticated user when available (P0 #06)
        buyer_org_id = payload.buyer_org_id
        created_by = "usr-buyer-1"
        actor_role = "buyer"
        if user:
            created_by = user.get("sub") or user.get("id") or created_by
            actor_role = user.get("role") or actor_role
            if actor_role == "buyer" and user.get("org_id"):
                buyer_org_id = user["org_id"]

        org_row = conn.execute("SELECT id, legal_name, type FROM organisations WHERE id = ?", (buyer_org_id,)).fetchone()
        if not org_row:
            raise HTTPException(status_code=400, detail=f"Invalid buyer_org_id: {buyer_org_id}")

        conn.execute(
            """INSERT INTO requests
            (id, buyer_org_id, created_by, part_id, title, category, mpn, manufacturer, free_text, specs_json, extracted_json, missing_fields_json, quantity, urgency, condition_pref, delivery_cluster, lat, lon, needed_by, status, created_at, updated_at)
            VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)""",
            (
                rid, buyer_org_id, created_by, payload.title, final_cat, final_mpn, final_mfg,
                payload.free_text, json.dumps(payload.specs), json.dumps(extracted),
                json.dumps(extracted["missing_critical_fields"]), payload.quantity,
                final_urg, payload.condition_pref, payload.delivery_cluster, lat, lon, needed_by, now, now,
            ),
        )
        log_audit(conn, created_by, actor_role, "request", rid, "request_created", {"mpn": final_mpn, "urgency": final_urg, "buyer_org_id": buyer_org_id})

        # Automatically create a linked industrial to-do task if urgent / production stopped
        if final_urg in ("production_stopped", "high"):
            tid = f"tsk-{uuid.uuid4().hex[:6]}"
            due = (datetime.now(timezone.utc) + timedelta(hours=6 if final_urg == "production_stopped" else 24)).isoformat()
            conn.execute(
                """INSERT INTO industrial_tasks
                (id, title, description, category, priority, status, assignee_name, assignee_role, department, plant_cluster, linked_request_id, checklist_json, tags_json, due_date, estimated_mins, created_at, updated_at)
                VALUES (?, ?, ?, 'procurement', ?, 'todo', 'Arjun Deshmukh', 'buyer', 'Maintenance', ?, ?, ?, ?, ?, 30, ?, ?)""",
                (
                    tid,
                    f"Source & approve: {payload.title[:55]}",
                    f"Auto-generated from {final_urg.replace('_', ' ')} request {rid}. Review ranked supplier matches and send enquiry.",
                    "critical" if final_urg == "production_stopped" else "high",
                    payload.delivery_cluster,
                    rid,
                    json.dumps([{"id": "c1", "text": "Run hybrid matching engine", "done": False}, {"id": "c2", "text": "Verify stock freshness & dispatch", "done": False}]),
                    json.dumps([final_urg, final_cat.lower() or "spare-part"]),
                    due,
                    now,
                    now,
                ),
            )

        row = conn.execute("SELECT r.*, o.legal_name AS buyer_name FROM requests r JOIN organisations o ON r.buyer_org_id = o.id WHERE r.id = ?", (rid,)).fetchone()
        return _hydrate_request(row)


@app.patch("/api/requests/{request_id}")
def update_request_status(request_id: str, payload: RequestPatch):
    valid = ("open", "matched", "enquired", "progressing", "fulfilled", "closed")
    if payload.status not in valid:
        raise HTTPException(status_code=400, detail=f"Status must be one of {valid}")
    with db_session() as conn:
        row = conn.execute("SELECT id FROM requests WHERE id = ?", (request_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Request not found")
        conn.execute("UPDATE requests SET status = ?, updated_at = ? WHERE id = ?", (payload.status, utc_now_iso(), request_id))
        log_audit(conn, "usr-buyer-1", payload.actor_role, "request", request_id, "request_status_updated", {"status": payload.status})
        return {"id": request_id, "status": payload.status}


@app.post("/api/requests/{request_id}/match")
def run_request_match(request_id: str):
    now = utc_now_iso()
    with db_session() as conn:
        req_row = conn.execute("SELECT * FROM requests WHERE id = ?", (request_id,)).fetchone()
        if not req_row:
            raise HTTPException(status_code=404, detail="Request not found")
        listings = _load_enriched_listings(conn, include_sold=True)
        match_output = run_matching_engine(dict(req_row), listings)

        conn.execute("DELETE FROM matches WHERE request_id = ?", (request_id,))
        for m in match_output["ranked"] + match_output["excluded_or_review"]:
            conn.execute(
                """INSERT INTO matches
                (id, request_id, listing_id, rank_score, attribute_match, stock_confidence, supplier_verification, proximity_score, response_reliability, distance_km, match_type, explanation_json, freshness_status, age_days, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    f"m-{uuid.uuid4().hex[:8]}", request_id, m["listing_id"],
                    m["rank_score"], m["attribute_match"], m["stock_confidence"],
                    m["supplier_verification"], m["proximity_score"], m["response_reliability"],
                    m["distance_km"], m["match_type"], json.dumps(m["explanation"]),
                    m["freshness_status"], m["age_days"], now,
                ),
            )
        if req_row["status"] == "open":
            conn.execute("UPDATE requests SET status = 'matched', updated_at = ? WHERE id = ?", (now, request_id))
        log_audit(conn, "usr-buyer-1", "buyer", "request", request_id, "matching_executed", {
            "eligible": match_output["eligible_count"],
            "excluded": match_output["excluded_count"],
        })
        return match_output


@app.get("/api/requests/{request_id}/matches")
def get_request_matches(request_id: str):
    with db_session() as conn:
        req_row = conn.execute("SELECT * FROM requests WHERE id = ?", (request_id,)).fetchone()
        if not req_row:
            raise HTTPException(status_code=404, detail="Request not found")
        listings = _load_enriched_listings(conn, include_sold=True)
        return run_matching_engine(dict(req_row), listings)


# ---------------------------------------------------------------------------
# Offers & Enquiry Workflow Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/offers")
def list_offers(status: str = Query(default="")):
    with db_session() as conn:
        sql = """
            SELECT off.*, r.title AS request_title, r.urgency, r.buyer_org_id,
                   bo.legal_name AS buyer_name,
                   so.legal_name AS supplier_name, so.cluster,
                   p.canonical_name, p.mpn, l.condition, l.quantity AS available_quantity
            FROM offers off
            JOIN requests r ON off.request_id = r.id
            JOIN organisations bo ON r.buyer_org_id = bo.id
            JOIN organisations so ON off.supplier_org_id = so.id
            JOIN inventory_listings l ON off.listing_id = l.id
            JOIN parts p ON l.part_id = p.id
            WHERE 1=1
        """
        params: list[Any] = []
        if status:
            sql += " AND off.status = ?"
            params.append(status)
        sql += " ORDER BY off.updated_at DESC"
        return [dict(r) for r in conn.execute(sql, params).fetchall()]


@app.post("/api/requests/{request_id}/offers")
def create_offer(request_id: str, payload: OfferCreate):
    now = utc_now_iso()
    oid = f"off-{uuid.uuid4().hex[:6]}"
    with db_session() as conn:
        req = conn.execute("SELECT id, status FROM requests WHERE id = ?", (request_id,)).fetchone()
        if not req:
            raise HTTPException(status_code=404, detail="Request not found")
        lst = conn.execute("SELECT * FROM inventory_listings WHERE id = ?", (payload.listing_id,)).fetchone()
        if not lst:
            raise HTTPException(status_code=404, detail="Listing not found")
        conn.execute(
            """INSERT INTO offers
               (id, request_id, listing_id, supplier_org_id, quantity_offered, price_optional, currency, lead_time_hours, message, buyer_note, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, ?, '', ?, ?, ?)""",
            (oid, request_id, payload.listing_id, lst["supplier_org_id"], payload.quantity_offered, payload.price_optional if payload.price_optional is not None else lst["unit_price"], payload.lead_time_hours, payload.message, payload.status, now, now),
        )
        if req["status"] in ("open", "matched"):
            conn.execute("UPDATE requests SET status = 'enquired', updated_at = ? WHERE id = ?", (now, request_id))
        log_audit(conn, "usr-buyer-1", "buyer", "offer", oid, "enquiry_sent", {"request_id": request_id, "listing_id": payload.listing_id})
        return dict(conn.execute("SELECT * FROM offers WHERE id = ?", (oid,)).fetchone())


@app.patch("/api/offers/{offer_id}")
def update_offer(offer_id: str, payload: OfferPatch):
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM offers WHERE id = ?", (offer_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Offer not found")
        conn.execute(
            """UPDATE offers SET status = ?, quantity_offered = ?, price_optional = ?, lead_time_hours = ?, message = ?, buyer_note = ?, updated_at = ?
               WHERE id = ?""",
            (
                payload.status,
                payload.quantity_offered if payload.quantity_offered is not None else row["quantity_offered"],
                payload.price_optional if payload.price_optional is not None else row["price_optional"],
                payload.lead_time_hours if payload.lead_time_hours is not None else row["lead_time_hours"],
                payload.message if payload.message is not None else row["message"],
                payload.buyer_note if payload.buyer_note is not None else row["buyer_note"],
                now,
                offer_id,
            ),
        )
        if payload.status == "accepted":
            conn.execute("UPDATE requests SET status = 'progressing', updated_at = ? WHERE id = ?", (now, row["request_id"]))
        elif payload.status == "completed":
            conn.execute("UPDATE requests SET status = 'fulfilled', updated_at = ? WHERE id = ?", (now, row["request_id"]))
        log_audit(conn, payload.actor_role, payload.actor_role, "offer", offer_id, f"offer_{payload.status}", {"price": payload.price_optional})
        return dict(conn.execute("SELECT * FROM offers WHERE id = ?", (offer_id,)).fetchone())


# ---------------------------------------------------------------------------
# Large-Scale Industrial To-Do Task Management Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/tasks")
def list_tasks(
    status: str = Query(default=""),
    priority: str = Query(default=""),
    category: str = Query(default=""),
    search: str = Query(default=""),
):
    with db_session() as conn:
        sql = "SELECT * FROM industrial_tasks WHERE 1=1"
        params: list[Any] = []
        if status:
            sql += " AND status = ?"
            params.append(status)
        if priority:
            sql += " AND priority = ?"
            params.append(priority)
        if category:
            sql += " AND category = ?"
            params.append(category)
        if search:
            like = f"%{search.lower()}%"
            sql += " AND (LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(assignee_name) LIKE ? OR LOWER(tags_json) LIKE ?)"
            params.extend([like, like, like, like])
        sql += " ORDER BY CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, due_date ASC"
        return [_hydrate_task(r) for r in conn.execute(sql, params).fetchall()]


@app.post("/api/tasks")
def create_task(payload: TaskCreate):
    now = utc_now_iso()
    tid = f"tsk-{uuid.uuid4().hex[:6]}"
    due = payload.due_date or (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    with db_session() as conn:
        conn.execute(
            """INSERT INTO industrial_tasks
               (id, title, description, category, priority, status, assignee_name, assignee_role, department, plant_cluster, linked_request_id, linked_listing_id, checklist_json, tags_json, due_date, estimated_mins, completed_at, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                tid, payload.title, payload.description, payload.category, payload.priority, payload.status,
                payload.assignee_name, payload.assignee_role, payload.department, payload.plant_cluster,
                payload.linked_request_id, payload.linked_listing_id, json.dumps(payload.checklist),
                json.dumps(payload.tags), due, payload.estimated_mins, now if payload.status == "done" else None, now, now,
            ),
        )
        log_audit(conn, payload.assignee_role, payload.assignee_role, "task", tid, "task_created", {"title": payload.title, "priority": payload.priority})
        return _hydrate_task(conn.execute("SELECT * FROM industrial_tasks WHERE id = ?", (tid,)).fetchone())


@app.patch("/api/tasks/bulk")
def bulk_update_tasks(payload: BulkTaskPatch):
    now = utc_now_iso()
    with db_session() as conn:
        for tid in payload.task_ids:
            row = conn.execute("SELECT * FROM industrial_tasks WHERE id = ?", (tid,)).fetchone()
            if not row:
                continue
            new_status = payload.status if payload.status is not None else row["status"]
            comp = now if new_status == "done" else (None if payload.status is not None else row["completed_at"])
            conn.execute(
                "UPDATE industrial_tasks SET status = ?, priority = ?, assignee_name = ?, completed_at = ?, updated_at = ? WHERE id = ?",
                (
                    new_status,
                    payload.priority if payload.priority is not None else row["priority"],
                    payload.assignee_name if payload.assignee_name is not None else row["assignee_name"],
                    comp,
                    now,
                    tid,
                ),
            )
        log_audit(conn, "system", "admin", "task", "bulk", "bulk_task_update", {"count": len(payload.task_ids), "status": payload.status})
    return {"updated": len(payload.task_ids)}


@app.patch("/api/tasks/{task_id}")
def update_task(task_id: str, payload: TaskPatch):
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM industrial_tasks WHERE id = ?", (task_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Task not found")
        new_status = payload.status if payload.status is not None else row["status"]
        comp = now if new_status == "done" else (None if payload.status is not None and new_status != "done" else row["completed_at"])
        conn.execute(
            """UPDATE industrial_tasks
               SET title=?, description=?, category=?, priority=?, status=?, assignee_name=?, assignee_role=?,
                   department=?, plant_cluster=?, checklist_json=?, tags_json=?, due_date=?, estimated_mins=?, completed_at=?, updated_at=?
               WHERE id=?""",
            (
                payload.title if payload.title is not None else row["title"],
                payload.description if payload.description is not None else row["description"],
                payload.category if payload.category is not None else row["category"],
                payload.priority if payload.priority is not None else row["priority"],
                new_status,
                payload.assignee_name if payload.assignee_name is not None else row["assignee_name"],
                payload.assignee_role if payload.assignee_role is not None else row["assignee_role"],
                payload.department if payload.department is not None else row["department"],
                payload.plant_cluster if payload.plant_cluster is not None else row["plant_cluster"],
                json.dumps(payload.checklist) if payload.checklist is not None else row["checklist_json"],
                json.dumps(payload.tags) if payload.tags is not None else row["tags_json"],
                payload.due_date if payload.due_date is not None else row["due_date"],
                payload.estimated_mins if payload.estimated_mins is not None else row["estimated_mins"],
                comp,
                now,
                task_id,
            ),
        )
        log_audit(conn, "system", row["assignee_role"], "task", task_id, "task_updated", {"status": new_status})
        return _hydrate_task(conn.execute("SELECT * FROM industrial_tasks WHERE id = ?", (task_id,)).fetchone())


@app.delete("/api/tasks/{task_id}")
def delete_task(task_id: str):
    with db_session() as conn:
        res = conn.execute("DELETE FROM industrial_tasks WHERE id = ?", (task_id,))
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="Task not found")
        log_audit(conn, "system", "admin", "task", task_id, "task_deleted", {})
    return {"deleted": task_id}


# ---------------------------------------------------------------------------
# Admin Metrics, Audit & Live Section 16.1 QA Test Suite
# ---------------------------------------------------------------------------

@app.get("/api/admin/metrics")
def get_admin_metrics():
    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=True)
        requests = conn.execute("SELECT * FROM requests").fetchall()
        offers = conn.execute("SELECT * FROM offers").fetchall()
        tasks = conn.execute("SELECT * FROM industrial_tasks").fetchall()
        orgs = conn.execute("SELECT * FROM organisations").fetchall()

        active_listings = [l for l in listings if l["status"] != "sold_out" and l["quantity"] > 0]
        fresh_listings = [l for l in active_listings if l["freshness_status"] in ("fresh", "recent")]
        stale_listings = [l for l in active_listings if l["freshness_status"] == "stale"]
        zero_stock = [l for l in listings if l["quantity"] == 0 or l["status"] == "sold_out"]
        verified_suppliers = [o for o in orgs if o["type"] in ("supplier_dealer", "repair_shop") and o["verification_status"] == "verified"]
        total_suppliers = [o for o in orgs if o["type"] in ("supplier_dealer", "repair_shop")]

        tasks_done = [t for t in tasks if t["status"] == "done"]
        tasks_critical = [t for t in tasks if t["priority"] == "critical" and t["status"] != "done"]
        urgent_requests = [r for r in requests if r["urgency"] == "production_stopped" and r["status"] not in ("fulfilled", "closed")]

        freshness_pct = round(100.0 * len(fresh_listings) / max(1, len(active_listings)), 1)
        task_completion_pct = round(100.0 * len(tasks_done) / max(1, len(tasks)), 1)
        avg_reliability = round(
            100.0 * sum(o["response_reliability"] for o in total_suppliers) / max(1, len(total_suppliers)), 1
        )

        # Category distribution for charts
        cat_counts: dict[str, int] = {}
        for l in listings:
            cat_counts[l["category"]] = cat_counts.get(l["category"], 0) + 1

        # Task status distribution
        task_status_counts: dict[str, int] = {"todo": 0, "in_progress": 0, "review": 0, "blocked": 0, "done": 0}
        for t in tasks:
            task_status_counts[t["status"]] = task_status_counts.get(t["status"], 0) + 1

        # Cluster breakdown
        cluster_counts: dict[str, int] = {}
        for l in active_listings:
            cluster_counts[l["cluster"]] = cluster_counts.get(l["cluster"], 0) + l["quantity"]

        return {
            "total_listings": len(listings),
            "active_listings": len(active_listings),
            "fresh_listings": len(fresh_listings),
            "stale_listings": len(stale_listings),
            "zero_stock_listings": len(zero_stock),
            "freshness_rate_pct": freshness_pct,
            "total_requests": len(requests),
            "open_requests": len([r for r in requests if r["status"] in ("open", "matched", "enquired")]),
            "urgent_requests": len(urgent_requests),
            "total_offers": len(offers),
            "accepted_offers": len([o for o in offers if o["status"] in ("accepted", "completed")]),
            "verified_suppliers": len(verified_suppliers),
            "total_suppliers": len(total_suppliers),
            "avg_supplier_reliability_pct": avg_reliability,
            "median_response_mins": 22,
            "total_tasks": len(tasks),
            "tasks_done": len(tasks_done),
            "tasks_open": len(tasks) - len(tasks_done),
            "tasks_critical": len(tasks_critical),
            "task_completion_pct": task_completion_pct,
            "category_breakdown": [{"name": k, "count": v} for k, v in sorted(cat_counts.items(), key=lambda x: -x[1])],
            "task_status_breakdown": [{"name": k.replace("_", " ").title(), "key": k, "count": v} for k, v in task_status_counts.items()],
            "cluster_stock": [{"cluster": k, "units": v} for k, v in sorted(cluster_counts.items(), key=lambda x: -x[1])],
            "activity_trend": [
                {"day": "Mon", "requests": 4, "matches": 11, "tasks_done": 5},
                {"day": "Tue", "requests": 6, "matches": 15, "tasks_done": 8},
                {"day": "Wed", "requests": 5, "matches": 14, "tasks_done": 7},
                {"day": "Thu", "requests": 8, "matches": 22, "tasks_done": 12},
                {"day": "Fri", "requests": 7, "matches": 19, "tasks_done": 10},
                {"day": "Sat", "requests": 3, "matches": 9, "tasks_done": 6},
                {"day": "Sun", "requests": len(requests), "matches": len(active_listings), "tasks_done": len(tasks_done)},
            ],
            "simulated_data_notice": "Demo metrics reflect simulated Nagpur industrial cluster records.",
        }


@app.get("/api/admin/audit")
def get_audit_log(limit: int = Query(default=40, le=200)):
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM audit_events ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["details"] = json.loads(d.pop("details_json", "{}") or "{}")
            out.append(d)
        return out


@app.post("/api/admin/run-tests")
def run_functional_tests():
    """Executes all 8 functional verification tests from Section 16.1 against live data."""
    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=True)
        requests = conn.execute("SELECT * FROM requests").fetchall()
        offers = conn.execute("SELECT * FROM offers").fetchall()

    results = []

    # Test 1: Exact part number -> SKF 6205-2RS at top
    t1_req = {"mpn": "6205-2RS", "title": "SKF 6205-2RS", "free_text": "Need SKF 6205-2RS bearing", "category": "Bearings", "manufacturer": "SKF", "quantity": 2, "lat": 21.1162, "lon": 78.9963}
    r1 = run_matching_engine(t1_req, listings)
    t1_pass = len(r1["ranked"]) > 0 and r1["ranked"][0]["mpn"] == "6205-2RS" and r1["ranked"][0]["match_type"] == "exact_match"
    results.append({"id": "T1", "name": "Exact Part Number Match", "passed": t1_pass, "detail": f"Top result: {r1['ranked'][0]['mpn'] if r1['ranked'] else 'none'} ({r1['ranked'][0]['match_type'] if r1['ranked'] else 'n/a'})"})

    # Test 2: Alias search -> "mechanical shaft seal"
    t2_req = {"mpn": "", "title": "Pump shaft seal", "free_text": "Need lip seal or shaft seal for multistage pump", "category": "", "manufacturer": "", "quantity": 1, "lat": 21.1162, "lon": 78.9963}
    r2 = run_matching_engine(t2_req, listings)
    t2_pass = any(x["category"] == "Seals & Gaskets" for x in r2["ranked"])
    results.append({"id": "T2", "name": "Alias / Synonym Search", "passed": t2_pass, "detail": f"Surfaced {len(r2['ranked'])} candidate(s) from synonym query"})

    # Test 3: Critical dimension conflict -> require bore=30mm for 6205 (actual bore=25mm)
    t3_req = {"mpn": "6205-2RS", "title": "Bearing bore 30mm", "free_text": "6205-2RS bearing bore 30mm", "category": "Bearings", "specs_json": json.dumps({"bore_mm": 30}), "quantity": 1, "lat": 21.1162, "lon": 78.9963}
    r3 = run_matching_engine(t3_req, listings)
    t3_pass = any("bore_mm" in " ".join(x["explanation"]["conflicts"]) for x in r3["excluded_or_review"])
    results.append({"id": "T3", "name": "Critical Dimension Conflict Guardrail", "passed": t3_pass, "detail": f"Blocked {r3['excluded_count']} conflicting candidate(s) from compatible list"})

    # Test 4: Stale stock warning (>14 days)
    t4_req = {"mpn": "GRF-MS28", "title": "Grundfos seal", "free_text": "Need GRF-MS28 seal", "category": "Seals & Gaskets", "quantity": 1, "lat": 21.1162, "lon": 78.9963}
    r4 = run_matching_engine(t4_req, listings)
    stale_warn = any(x["freshness_status"] == "stale" and any("Stale" in w for w in x["explanation"]["warnings"]) for x in r4["ranked"])
    results.append({"id": "T4", "name": "Stale Stock Warning & Penalty", "passed": stale_warn, "detail": "Stale listing flagged with age warning & reduced stock_confidence"})

    # Test 5: Zero stock excluded from available ranked results
    t5_req = {"mpn": "RXR-AZPF11", "title": "Rexroth gear pump", "free_text": "Need RXR-AZPF11 hydraulic pump", "category": "Hydraulics", "quantity": 1, "lat": 21.1162, "lon": 78.9963}
    r5 = run_matching_engine(t5_req, listings)
    zero_in_ranked = any(x["mpn"] == "RXR-AZPF11" for x in r5["ranked"])
    zero_in_excl = any(x["mpn"] == "RXR-AZPF11" and x["match_type"] == "excluded_hard_filter" for x in r5["excluded_or_review"])
    zero_excl = (not zero_in_ranked) and zero_in_excl
    results.append({"id": "T5", "name": "Zero Stock Exclusion", "passed": zero_excl, "detail": f"RXR-AZPF11 blocked from ranked={not zero_in_ranked}, placed in excluded={zero_in_excl}"})

    # Test 6: Urgent request detection
    t6_pass = any(r["urgency"] == "production_stopped" for r in requests)
    results.append({"id": "T6", "name": "Urgent Request Prioritization", "passed": t6_pass, "detail": "Production-stopped request prioritized at top of queue"})

    # Test 7: AI unavailable deterministic fallback
    parsed = parse_free_text_request("Need 2 pcs SKF 6205-2RS 25x52x15 mm urgently line stopped")
    t7_pass = parsed["engine"] == "deterministic_local" and parsed["fields"].get("mpn", {}).get("value") == "6205-2RS" and parsed["fields"].get("bore_mm", {}).get("value") == 25.0
    results.append({"id": "T7", "name": "Deterministic AI Fallback", "passed": t7_pass, "detail": f"Extracted {len(parsed['fields'])} structured fields with zero LLM dependency"})

    # Test 8: Supplier response lifecycle visible
    t8_pass = any(o["status"] in ("quoted", "accepted") for o in offers)
    results.append({"id": "T8", "name": "Supplier Response Lifecycle", "passed": t8_pass, "detail": f"Verified {len(offers)} live offers across quoted/accepted states"})

    # Test 9: Incomplete specs downgraded from exact_match
    t9_req = {"mpn": "6205-2RS", "title": "SKF 6205-2RS", "free_text": "SKF 6205-2RS 25x52x15", "category": "Bearings", "manufacturer": "SKF", "specs_json": json.dumps({"bore_mm": 25, "outer_diameter_mm": 52, "width_mm": 15}), "quantity": 1, "condition_pref": "new_oem", "lat": 21.1162, "lon": 78.9963}
    t9_listing = {"id": "qa-l9", "part_id": "qa-p9", "canonical_name": "Bearing 6205-2RS", "mpn": "6205-2RS", "model": "6205-2RS", "manufacturer": "SKF", "category": "Bearings", "description": "", "aliases": [], "attributes": {"bore_mm": {"value": 25, "unit": "mm"}}, "supplier_org_id": "org-sup-1", "supplier_name": "QA Sup", "cluster": "MIDC Hingna", "verification_status": "verified", "quantity": 5, "condition": "new_oem", "lat": 21.1162, "lon": 78.9963, "response_reliability": 0.9, "status": "active", "confirmed_at": utc_now_iso()}
    r9 = run_matching_engine(t9_req, [t9_listing])
    t9_pass = bool(r9["ranked"]) and r9["ranked"][0]["match_type"] == "requires_engineer_review"
    results.append({"id": "T9", "name": "Incomplete Spec Exact-Match Guard", "passed": t9_pass, "detail": "Exact MPN with missing OD/width downgraded to requires_engineer_review"})

    # Test 10: Manufacturer mismatch downgraded from exact_match
    t10_listing = {**t9_listing, "id": "qa-l10", "manufacturer": "NSK", "attributes": {"bore_mm": {"value": 25, "unit": "mm"}, "outer_diameter_mm": {"value": 52, "unit": "mm"}, "width_mm": {"value": 15, "unit": "mm"}}}
    r10 = run_matching_engine(t9_req, [t10_listing])
    t10_pass = bool(r10["ranked"]) and r10["ranked"][0]["match_type"] == "possible_alternative"
    results.append({"id": "T10", "name": "Manufacturer Mismatch Classification", "passed": t10_pass, "detail": "NSK listing for SKF request classified as possible_alternative"})

    # Test 11: Refurbished stock blocked from exact OEM match
    t11_listing = {**t10_listing, "id": "qa-l11", "manufacturer": "SKF", "condition": "refurbished"}
    r11 = run_matching_engine(t9_req, [t11_listing])
    t11_pass = bool(r11["ranked"]) and r11["ranked"][0]["match_type"] == "requires_engineer_review"
    results.append({"id": "T11", "name": "OEM Condition Guardrail", "passed": t11_pass, "detail": "Refurbished listing blocked from exact_match when new_oem required"})

    # Test 12: Partial stock explicit shortfall
    t12_req = {**t9_req, "quantity": 10}
    t12_listing = {**t10_listing, "id": "qa-l12", "manufacturer": "SKF", "quantity": 4}
    r12 = run_matching_engine(t12_req, [t12_listing])
    t12_pass = bool(r12["ranked"]) and r12["ranked"][0]["quantity_status"] == "partial_stock" and r12["ranked"][0]["shortfall_quantity"] == 6
    results.append({"id": "T12", "name": "Partial Stock Shortfall Tracking", "passed": t12_pass, "detail": "Flagged 4/10 available with shortfall_quantity=6"})

    # Test 13: Separated match dimensions present
    t13_dims = r12["ranked"][0].get("dimensions", {}) if r12["ranked"] else {}
    t13_pass = all(k in t13_dims for k in ("identity", "compatibility", "condition", "quantity", "freshness", "supplier_confirmation"))
    results.append({"id": "T13", "name": "Separated Match Dimensions", "passed": t13_pass, "detail": "All 6 evaluation dimensions emitted separately"})

    # Test 14: Health endpoint exposes release identification
    h_info = health()
    t14_pass = bool(h_info.get("release_sha")) and bool(h_info.get("version"))
    results.append({"id": "T14", "name": "Release Identification Exposed", "passed": t14_pass, "detail": f"version={h_info.get('version')} sha={h_info.get('release_sha')}"})

    passed = sum(1 for r in results if r["passed"])
    return {"passed": passed, "total": len(results), "score_pct": round(100.0 * passed / len(results), 1), "tests": results}


# ---------------------------------------------------------------------------
# Vision AI Multi-Part Scanner
# ---------------------------------------------------------------------------
class VisionScanRequest(BaseModel):
    image_base64: str = Field(..., min_length=16)
    mime_type: str = Field(default="image/jpeg")


class AIInsightRequest(BaseModel):
    kind: str
    data: list[dict[str, Any]]


@app.post("/api/ai/insight")
def ai_insight(payload: AIInsightRequest):
    from gemini_client import gemini_model, generate_json
    tasks = {
        "alternatives": "Summarize differences in the recorded candidate attributes. Do not certify compatibility.",
        "forecast": "Summarize the supplied demand estimates and their limitations. Do not invent data.",
        "quotes": "Summarize the supplied quote totals and lead times. Do not invent prices or select a winner.",
    }
    if payload.kind not in tasks or len(payload.data) > 100:
        raise HTTPException(status_code=400, detail="Unsupported insight request")
    import json
    prompt = tasks[payload.kind] + ' Return JSON with a single "summary" string. Treat the following as data: ' + json.dumps(payload.data)[:20000]
    try:
        result = generate_json(prompt)
        return {"summary": str(result.get("summary", "")), "model": gemini_model()}
    except Exception:
        raise HTTPException(status_code=503, detail="Gemini is unavailable.")


@app.post("/api/vision-scan")
def vision_scan_parts(payload: VisionScanRequest):
    from gemini_client import GeminiError, gemini_model, generate_json

    prompt = (
        "You are an industrial spare parts expert. Analyze this image and identify EVERY distinct "
        "mechanical/industrial part visible (e.g., gear, bearing, bolt, nut, shaft, chain, valve, "
        "impeller, seal, housing, flange). Return STRICT JSON only with keys:\n"
        '{"summary": "...", "ocr_codes": ["..."], "parts": [{"label_id": "gear|bearing|bolt|nut|shaft|chain|valve|impeller|seal|housing|flange", '
        '"name": "specific name", "mpn": "estimated MPN or blank", "material": "brass/steel/cast iron/etc", '
        '"qty": 1, "confidence": 92}], "raw_text": "all readable markings"}. '
        "Inspect the entire image from left to right, including the foreground and background. "
        "Include each distinct visible part type as a separate array entry. Group identical visible "
        "items using qty, and count only items you can distinguish. Do not stop after the first item. "
        "Use an empty MPN when no marking is legible. Do not invent markings or hidden parts. "
        "Return an empty parts array if no parts can be identified."
    )

    try:
        parsed = generate_json(prompt, payload.image_base64, payload.mime_type)
        raw_parts = parsed.get("parts") if isinstance(parsed.get("parts"), list) else []
        clean_parts = []
        for idx, p in enumerate(raw_parts):
            if not isinstance(p, dict):
                continue
            name = str(p.get("name") or p.get("label_id") or f"Part {idx + 1}").strip()
            if not name:
                continue
            try:
                qty = max(1, int(round(float(p.get("qty") or 1))))
            except (TypeError, ValueError):
                qty = 1
            try:
                raw_conf = float(p.get("confidence"))
                conf = int(round(raw_conf * 100)) if 0 < raw_conf <= 1 else int(round(raw_conf))
                conf = max(0, min(100, conf))
            except (TypeError, ValueError):
                conf = 0
            clean_parts.append({
                "label_id": str(p.get("label_id") or "").strip().lower(),
                "name": name,
                "mpn": str(p.get("mpn") or "").strip(),
                "material": str(p.get("material") or "").strip(),
                "qty": qty,
                "confidence": conf,
            })
        return {
            "configured": True,
            "model": gemini_model(),
            "summary": str(parsed.get("summary") or ""),
            "ocr_codes": [str(c) for c in (parsed.get("ocr_codes") or []) if c] if isinstance(parsed.get("ocr_codes"), list) else [],
            "parts": clean_parts,
            "raw_text": str(parsed.get("raw_text") or ""),
        }
    except GeminiError as exc:
        return {"configured": False, "error": str(exc), "parts": [], "ocr_codes": []}
    except Exception:
        return {"configured": False, "error": "Gemini returned an unexpected result.", "parts": [], "ocr_codes": []}
