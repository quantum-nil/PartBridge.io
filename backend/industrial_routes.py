"""Industrial Efficiency API Router for PartBridge.io (Features 54–82).

Clean modular endpoints focused on reducing downtime, preventing stockouts,
automating triage, measuring SLA adherence, and improving auditability.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from database import db_session, log_audit, utc_now_iso
from matching import normalize_mpn

router = APIRouter()


@router.get("/api/inventory/low-stock")
def get_low_stock_inventory(threshold: int = Query(default=5, ge=0)):
    """Feature 54: Identify active/zero-stock listings at or below reorder threshold."""
    from main import _load_enriched_listings

    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=True)

    flagged = []
    for item in listings:
        qty = int(item.get("quantity") or 0)
        if qty <= threshold:
            severity = "critical_stockout" if qty == 0 else ("low_urgent" if qty <= 2 else "reorder_soon")
            flagged.append({
                "id": item["id"],
                "mpn": item["mpn"],
                "canonical_name": item["canonical_name"],
                "category": item["category"],
                "supplier_name": item["supplier_name"],
                "cluster": item["cluster"],
                "quantity": qty,
                "bin_location": item.get("bin_location"),
                "severity": severity,
                "recommended_order_qty": max(5, threshold * 2 - qty),
            })

    flagged.sort(key=lambda x: (x["quantity"], x["mpn"]))
    return {
        "threshold": threshold,
        "total_flagged": len(flagged),
        "critical_stockouts": sum(1 for x in flagged if x["quantity"] == 0),
        "items": flagged,
    }


@router.get("/api/requests/duplicates")
def detect_duplicate_requests():
    """Feature 55: Detect open/active buyer requests sharing the same normalized MPN or title."""
    with db_session() as conn:
        rows = conn.execute(
            """SELECT id, buyer_org_id, title, mpn, category, quantity, urgency, status, delivery_cluster, created_at
               FROM requests WHERE status NOT IN ('fulfilled', 'closed')
               ORDER BY created_at DESC"""
        ).fetchall()

    groups: dict[str, list[dict]] = {}
    for r in rows:
        key = normalize_mpn(r["mpn"] or "") or r["title"].strip().lower()[:40]
        if not key:
            continue
        groups.setdefault(key, []).append(dict(r))

    duplicates = [
        {"match_key": k, "count": len(items), "requests": items}
        for k, items in groups.items()
        if len(items) > 1
    ]
    return {"duplicate_groups": len(duplicates), "groups": duplicates}


@router.post("/api/requests/{request_id}/clone")
def clone_request(request_id: str):
    """Feature 56: Duplicate an existing request for fast repeat procurement."""
    import uuid
    from datetime import datetime, timedelta, timezone

    now = utc_now_iso()
    new_id = f"req-{uuid.uuid4().hex[:6]}"
    needed_by = (datetime.now(timezone.utc) + timedelta(hours=48)).isoformat()
    with db_session() as conn:
        src = conn.execute("SELECT * FROM requests WHERE id = ?", (request_id,)).fetchone()
        if not src:
            raise HTTPException(status_code=404, detail="Source request not found")
        conn.execute(
            """INSERT INTO requests
               (id, buyer_org_id, created_by, part_id, title, category, mpn, manufacturer, free_text,
                specs_json, extracted_json, missing_fields_json, quantity, urgency, condition_pref,
                delivery_cluster, lat, lon, needed_by, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)""",
            (
                new_id, src["buyer_org_id"], src["created_by"], src["part_id"],
                f"[Repeat] {src['title']}", src["category"], src["mpn"], src["manufacturer"],
                src["free_text"], src["specs_json"], src["extracted_json"], src["missing_fields_json"],
                src["quantity"], src["urgency"], src["condition_pref"],
                src["delivery_cluster"], src["lat"], src["lon"], needed_by, now, now,
            ),
        )
        log_audit(conn, "usr-buyer-1", "buyer", "request", new_id, "request_cloned", {"source_id": request_id})
        row = conn.execute("SELECT * FROM requests WHERE id = ?", (new_id,)).fetchone()
        return dict(row)


class BulkRequestStatusPayload(BaseModel):
    request_ids: list[str] = Field(min_length=1)
    status: str


@router.post("/api/requests/bulk-status")
def bulk_update_request_status(payload: BulkRequestStatusPayload):
    """Feature 57: Bulk-transition multiple buyer requests in one atomic audited call."""
    valid = ("open", "matched", "enquired", "progressing", "fulfilled", "closed")
    if payload.status not in valid:
        raise HTTPException(status_code=400, detail=f"Status must be one of {valid}")
    now = utc_now_iso()
    updated = 0
    with db_session() as conn:
        for rid in payload.request_ids:
            res = conn.execute(
                "UPDATE requests SET status = ?, updated_at = ? WHERE id = ?",
                (payload.status, now, rid),
            )
            updated += res.rowcount
        log_audit(conn, "usr-buyer-1", "buyer", "request", "bulk", "request_bulk_status", {
            "count": updated,
            "status": payload.status,
        })
    return {"updated_count": updated, "status": payload.status}


@router.get("/api/suppliers/sla")
def get_supplier_sla_metrics():
    """Feature 58: Compute SLA compliance, median response latency, and quote win rate per supplier."""
    with db_session() as conn:
        orgs = conn.execute(
            """SELECT id, legal_name, type, verification_status, cluster, response_reliability, median_response_mins
               FROM organisations WHERE type IN ('supplier_dealer', 'repair_shop')"""
        ).fetchall()
        out = []
        for o in orgs:
            offers = conn.execute(
                "SELECT status FROM offers WHERE supplier_org_id = ?", (o["id"],)
            ).fetchall()
            total_off = len(offers)
            accepted = sum(1 for x in offers if x["status"] in ("accepted", "completed"))
            quoted = sum(1 for x in offers if x["status"] in ("quoted", "accepted", "completed"))
            sla_tier = (
                "platinum" if o["median_response_mins"] <= 15 and o["response_reliability"] >= 0.92
                else ("gold" if o["median_response_mins"] <= 30 and o["response_reliability"] >= 0.85 else "standard")
            )
            out.append({
                "org_id": o["id"],
                "legal_name": o["legal_name"],
                "cluster": o["cluster"],
                "verification_status": o["verification_status"],
                "median_response_mins": o["median_response_mins"],
                "response_reliability_pct": round(float(o["response_reliability"]) * 100, 1),
                "total_offers": total_off,
                "quote_response_rate_pct": round((quoted / max(1, total_off)) * 100, 1) if total_off else 100.0,
                "win_rate_pct": round((accepted / max(1, total_off)) * 100, 1) if total_off else 0.0,
                "sla_tier": sla_tier,
            })
    out.sort(key=lambda x: (-x["response_reliability_pct"], x["median_response_mins"]))
    return {"suppliers": out, "count": len(out)}


class ReserveStockPayload(BaseModel):
    quantity: int = Field(ge=1)
    note: str = ""


@router.post("/api/inventory/{listing_id}/reserve")
def reserve_inventory_stock(listing_id: str, payload: ReserveStockPayload):
    """Feature 59: Atomically reserve stock units to prevent double-selling during active enquiries."""
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute("SELECT id, quantity, status, notes FROM inventory_listings WHERE id = ?", (listing_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Listing not found")
        if int(row["quantity"]) < payload.quantity:
            raise HTTPException(status_code=409, detail=f"Insufficient stock: only {row['quantity']} available")
        new_qty = int(row["quantity"]) - payload.quantity
        new_status = "sold_out" if new_qty == 0 else "reserved"
        note_append = f" [Reserved {payload.quantity}: {payload.note}]" if payload.note else f" [Reserved {payload.quantity} units]"
        conn.execute(
            "UPDATE inventory_listings SET quantity = ?, status = ?, notes = ?, updated_at = ? WHERE id = ?",
            (new_qty, new_status, (row["notes"] or "") + note_append, now, listing_id),
        )
        log_audit(conn, "usr-sup-1", "supplier", "inventory_listing", listing_id, "stock_reserved", {
            "reserved_qty": payload.quantity,
            "remaining_qty": new_qty,
        })
        return {"id": listing_id, "reserved_qty": payload.quantity, "remaining_qty": new_qty, "status": new_status}


@router.get("/api/inventory/valuation")
def get_inventory_valuation():
    """Feature 60: Compute total stock value across categories, clusters, and conditions."""
    from main import _load_enriched_listings

    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=False)

    total_value = 0.0
    total_units = 0
    by_category: dict[str, float] = {}
    by_cluster: dict[str, float] = {}
    by_condition: dict[str, float] = {}

    for it in listings:
        qty = int(it.get("quantity") or 0)
        price = float(it.get("unit_price") or 0.0)
        val = qty * price
        total_value += val
        total_units += qty
        by_category[it["category"]] = round(by_category.get(it["category"], 0.0) + val, 2)
        by_cluster[it["cluster"]] = round(by_cluster.get(it["cluster"], 0.0) + val, 2)
        by_condition[it["condition"]] = round(by_condition.get(it["condition"], 0.0) + val, 2)

    return {
        "currency": "INR",
        "total_value_inr": round(total_value, 2),
        "total_units": total_units,
        "by_category": [{"name": k, "value_inr": v} for k, v in sorted(by_category.items(), key=lambda x: -x[1])],
        "by_cluster": [{"name": k, "value_inr": v} for k, v in sorted(by_cluster.items(), key=lambda x: -x[1])],
        "by_condition": [{"name": k, "value_inr": v} for k, v in sorted(by_condition.items(), key=lambda x: -x[1])],
    }


@router.get("/api/tasks/sla-risk")
def get_task_sla_risk(warning_hours: float = Query(default=24.0, ge=1.0)):
    """Feature 61: Flag open industrial tasks that are overdue or nearing SLA breach."""
    from datetime import datetime, timezone

    now = datetime.now(timezone.utc)
    overdue = []
    at_risk = []
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, title, priority, status, assignee_name, plant_cluster, due_date FROM industrial_tasks WHERE status != 'done'"
        ).fetchall()
    for r in rows:
        try:
            due = datetime.fromisoformat(r["due_date"].replace("Z", "+00:00"))
            if due.tzinfo is None:
                due = due.replace(tzinfo=timezone.utc)
            hrs = round((due - now).total_seconds() / 3600.0, 1)
        except Exception:
            continue
        item = {**dict(r), "hours_remaining": hrs}
        if hrs < 0:
            overdue.append(item)
        elif hrs <= warning_hours:
            at_risk.append(item)

    overdue.sort(key=lambda x: x["hours_remaining"])
    at_risk.sort(key=lambda x: x["hours_remaining"])
    return {
        "warning_hours": warning_hours,
        "overdue_count": len(overdue),
        "at_risk_count": len(at_risk),
        "overdue": overdue,
        "at_risk": at_risk,
    }


@router.post("/api/inventory/{listing_id}/create-reorder-task")
def create_reorder_task_from_listing(listing_id: str, reorder_qty: int = Query(default=10, ge=1)):
    """Feature 62: One-click creation of a procurement task linked to a low-stock listing."""
    import json
    import uuid
    from datetime import datetime, timedelta, timezone

    now = utc_now_iso()
    due = (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat()
    tid = f"tsk-{uuid.uuid4().hex[:6]}"
    with db_session() as conn:
        row = conn.execute(
            """SELECT l.id, l.quantity, l.bin_location, p.mpn, p.canonical_name, o.cluster
               FROM inventory_listings l
               JOIN parts p ON l.part_id = p.id
               JOIN organisations o ON l.supplier_org_id = o.id
               WHERE l.id = ?""",
            (listing_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Listing not found")
        prio = "critical" if int(row["quantity"]) == 0 else "high"
        title = f"Reorder {reorder_qty}× {row['mpn']} ({row['canonical_name'][:32]})"
        conn.execute(
            """INSERT INTO industrial_tasks
               (id, title, description, category, priority, status, assignee_name, assignee_role,
                department, plant_cluster, linked_listing_id, checklist_json, tags_json, due_date, estimated_mins, created_at, updated_at)
               VALUES (?, ?, ?, 'procurement', ?, 'todo', 'Arjun Deshmukh', 'buyer',
                       'Inventory Ops', ?, ?, ?, ?, ?, 25, ?, ?)""",
            (
                tid, title,
                f"Current stock at bin {row['bin_location']} is {row['quantity']}. Trigger replenishment for {reorder_qty} units.",
                prio, row["cluster"], listing_id,
                json.dumps([{"id": "c1", "text": "Confirm supplier quote & lead time", "done": False}, {"id": "c2", "text": "Issue PO & update bin ETA", "done": False}]),
                json.dumps(["reorder", "low-stock", row["mpn"].lower()]),
                due, now, now,
            ),
        )
        log_audit(conn, "usr-buyer-1", "buyer", "task", tid, "reorder_task_created", {"listing_id": listing_id, "reorder_qty": reorder_qty})
    return {"task_id": tid, "title": title, "priority": prio, "linked_listing_id": listing_id}


@router.get("/api/requests/summary")
def get_requests_summary():
    """Feature 63: Aggregate buyer request counts by status, urgency, category, and cluster."""
    with db_session() as conn:
        rows = conn.execute("SELECT status, urgency, category, delivery_cluster, quantity FROM requests").fetchall()
    by_status: dict[str, int] = {}
    by_urgency: dict[str, int] = {}
    by_category: dict[str, int] = {}
    by_cluster: dict[str, int] = {}
    total_qty = 0
    for r in rows:
        by_status[r["status"]] = by_status.get(r["status"], 0) + 1
        by_urgency[r["urgency"]] = by_urgency.get(r["urgency"], 0) + 1
        cat = r["category"] or "Uncategorized"
        by_category[cat] = by_category.get(cat, 0) + 1
        by_cluster[r["delivery_cluster"]] = by_cluster.get(r["delivery_cluster"], 0) + 1
        total_qty += int(r["quantity"] or 0)
    return {
        "total_requests": len(rows),
        "total_requested_units": total_qty,
        "by_status": by_status,
        "by_urgency": by_urgency,
        "by_category": by_category,
        "by_cluster": by_cluster,
    }


@router.get("/api/parts/lookup")
def lookup_canonical_parts(q: str = Query(default="", min_length=0), limit: int = Query(default=10, ge=1, le=50)):
    """Feature 64: Fast MPN, manufacturer, name, and alias autocomplete lookup."""
    import json

    term = q.strip().lower()
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, category, canonical_name, manufacturer, mpn, model, aliases_json FROM parts ORDER BY mpn ASC"
        ).fetchall()
    matches = []
    for r in rows:
        aliases = json.loads(r["aliases_json"] or "[]")
        hay = f"{r['mpn']} {r['canonical_name']} {r['manufacturer']} {r['category']} {' '.join(aliases)}".lower()
        if not term or term in hay:
            matches.append({
                "id": r["id"],
                "mpn": r["mpn"],
                "canonical_name": r["canonical_name"],
                "manufacturer": r["manufacturer"],
                "category": r["category"],
                "model": r["model"],
                "aliases": aliases,
            })
        if len(matches) >= limit:
            break
    return {"query": q, "count": len(matches), "items": matches}


class StockAdjustItem(BaseModel):
    listing_id: str
    delta: int


class BulkStockAdjustPayload(BaseModel):
    adjustments: list[StockAdjustItem] = Field(min_length=1)


@router.post("/api/inventory/bulk-adjust")
def bulk_adjust_inventory(payload: BulkStockAdjustPayload):
    """Feature 65: Apply cycle-count stock deltas to multiple listings atomically."""
    now = utc_now_iso()
    results = []
    with db_session() as conn:
        for adj in payload.adjustments:
            row = conn.execute("SELECT id, quantity, status FROM inventory_listings WHERE id = ?", (adj.listing_id,)).fetchone()
            if not row:
                continue
            new_qty = max(0, int(row["quantity"]) + adj.delta)
            new_status = "sold_out" if new_qty == 0 else ("active" if row["status"] == "sold_out" else row["status"])
            conn.execute(
                "UPDATE inventory_listings SET quantity = ?, status = ?, confirmed_at = ?, updated_at = ? WHERE id = ?",
                (new_qty, new_status, now, now, adj.listing_id),
            )
            results.append({"listing_id": adj.listing_id, "previous_qty": row["quantity"], "new_qty": new_qty, "status": new_status})
        log_audit(conn, "usr-sup-1", "supplier", "inventory_listing", "bulk_adjust", "cycle_count_adjusted", {"count": len(results)})
    return {"adjusted_count": len(results), "results": results}


@router.get("/api/tasks/checklist-health")
def get_task_checklist_health():
    """Feature 66: Aggregate sub-checklist completion across all open industrial tasks."""
    import json

    with db_session() as conn:
        rows = conn.execute("SELECT id, title, status, checklist_json FROM industrial_tasks").fetchall()
    total_steps = 0
    done_steps = 0
    incomplete_tasks = []
    for r in rows:
        items = json.loads(r["checklist_json"] or "[]")
        t_total = len(items)
        t_done = sum(1 for c in items if c.get("done"))
        total_steps += t_total
        done_steps += t_done
        if r["status"] != "done" and t_total > 0 and t_done < t_total:
            incomplete_tasks.append({
                "task_id": r["id"],
                "title": r["title"],
                "done_steps": t_done,
                "total_steps": t_total,
                "completion_pct": round((t_done / t_total) * 100, 1),
            })
    return {
        "total_steps": total_steps,
        "completed_steps": done_steps,
        "overall_pct": round((done_steps / max(1, total_steps)) * 100, 1),
        "incomplete_open_tasks": incomplete_tasks,
    }


@router.get("/api/inventory/freshness-report")
def get_inventory_freshness_report():
    """Feature 67: Segment active inventory into freshness aging buckets (<=2d, 3-7d, 8-14d, >14d)."""
    from main import _load_enriched_listings

    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=False)
    buckets = {"fresh_0_2d": 0, "recent_3_7d": 0, "aging_8_14d": 0, "stale_over_14d": 0}
    stale_items = []
    for it in listings:
        st = it.get("freshness_status")
        if st == "fresh":
            buckets["fresh_0_2d"] += 1
        elif st == "recent":
            buckets["recent_3_7d"] += 1
        elif st == "aging":
            buckets["aging_8_14d"] += 1
        else:
            buckets["stale_over_14d"] += 1
            stale_items.append({"id": it["id"], "mpn": it["mpn"], "supplier_name": it["supplier_name"], "age_days": it["age_days"]})
    total = max(1, len(listings))
    return {
        "total_active": len(listings),
        "buckets": buckets,
        "fresh_or_recent_pct": round(((buckets["fresh_0_2d"] + buckets["recent_3_7d"]) / total) * 100, 1),
        "stale_items": stale_items,
    }


@router.get("/api/geo/distances")
def get_cluster_distance_matrix():
    """Feature 68: Haversine distance matrix (km) between all configured industrial clusters."""
    from main import CLUSTER_COORDS
    from matching import haversine_km

    names = sorted(CLUSTER_COORDS.keys())
    matrix: dict[str, dict[str, float]] = {}
    for a in names:
        lat1, lon1 = CLUSTER_COORDS[a]
        matrix[a] = {}
        for b in names:
            lat2, lon2 = CLUSTER_COORDS[b]
            matrix[a][b] = 0.0 if a == b else haversine_km(lat1, lon1, lat2, lon2)
    return {"clusters": names, "unit": "km", "matrix": matrix}


@router.get("/api/analytics/downtime-risk")
def get_downtime_risk_summary():
    """Feature 69: Score open production-stopped/high requests and zero-stock critical parts."""
    with db_session() as conn:
        urgent_reqs = conn.execute(
            "SELECT id, title, mpn, urgency, status, delivery_cluster FROM requests WHERE urgency IN ('production_stopped', 'high') AND status NOT IN ('fulfilled', 'closed')"
        ).fetchall()
        zero_stock = conn.execute(
            """SELECT l.id, p.mpn, p.canonical_name, o.cluster
               FROM inventory_listings l
               JOIN parts p ON l.part_id = p.id
               JOIN organisations o ON l.supplier_org_id = o.id
               WHERE l.quantity = 0 OR l.status = 'sold_out'"""
        ).fetchall()
        crit_tasks = conn.execute(
            "SELECT COUNT(*) AS c FROM industrial_tasks WHERE priority = 'critical' AND status != 'done'"
        ).fetchone()["c"]

    stopped = sum(1 for r in urgent_reqs if r["urgency"] == "production_stopped")
    risk_score = min(100, stopped * 35 + (len(urgent_reqs) - stopped) * 12 + len(zero_stock) * 8 + int(crit_tasks) * 10)
    level = "critical" if risk_score >= 70 else ("elevated" if risk_score >= 40 else "normal")
    return {
        "risk_score": risk_score,
        "risk_level": level,
        "production_stopped_count": stopped,
        "high_urgency_open": len(urgent_reqs),
        "zero_stock_listings": len(zero_stock),
        "critical_open_tasks": int(crit_tasks),
        "urgent_requests": [dict(r) for r in urgent_reqs],
    }


@router.get("/api/offers/compare/{request_id}")
def compare_offers_for_request(request_id: str):
    """Feature 70: Side-by-side quote comparison matrix sorted by price, lead time, and reliability."""
    with db_session() as conn:
        req = conn.execute(
            "SELECT id, title, mpn, quantity, urgency, status, delivery_cluster FROM requests WHERE id = ?",
            (request_id,),
        ).fetchone()
        if not req:
            raise HTTPException(status_code=404, detail="Request not found")
        rows = conn.execute(
            """SELECT o.id, o.listing_id, o.supplier_org_id, o.quantity_offered, o.price_optional,
                      o.currency, o.lead_time_hours, o.status, o.message, o.created_at,
                      org.legal_name AS supplier_name, org.cluster, org.verification_status,
                      org.response_reliability, org.median_response_mins,
                      l.condition, l.warranty_months, l.quantity AS available_qty
               FROM offers o
               JOIN organisations org ON o.supplier_org_id = org.id
               LEFT JOIN inventory_listings l ON o.listing_id = l.id
               WHERE o.request_id = ?""",
            (request_id,),
        ).fetchall()

    matrix = []
    for r in rows:
        item = dict(r)
        unit_price = item.get("price_optional")
        qty = int(item.get("quantity_offered") or req["quantity"] or 1)
        item["estimated_total"] = round(float(unit_price) * qty, 2) if unit_price is not None else None
        item["covers_full_qty"] = int(item.get("quantity_offered") or 0) >= int(req["quantity"] or 1)
        # Composite value score (lower lead time, higher reliability, lower price rank better)
        rel = float(item.get("response_reliability") or 0.5)
        lead = float(item.get("lead_time_hours") or 48)
        item["value_score"] = round(
            (rel * 50) + max(0.0, 30 - lead * 0.5) + (20 if item["covers_full_qty"] else 5),
            1,
        )
        matrix.append(item)

    matrix.sort(key=lambda x: (-x["value_score"], x["estimated_total"] if x["estimated_total"] is not None else 1e12, x["lead_time_hours"] or 999))
    best_price = min((m["estimated_total"] for m in matrix if m["estimated_total"] is not None), default=None)
    fastest = min((m["lead_time_hours"] for m in matrix if m["lead_time_hours"] is not None), default=None)
    return {
        "request": dict(req),
        "offer_count": len(matrix),
        "best_estimated_total": best_price,
        "fastest_lead_time_hours": fastest,
        "recommended_offer_id": matrix[0]["id"] if matrix else None,
        "comparison": matrix,
    }


@router.post("/api/offers/{offer_id}/auto-task")
def create_task_from_offer(offer_id: str, assignee_name: str = Query(default="Dispatch Lead")):
    """Feature 71: Create a linked dispatch/QA follow-up task from an offer."""
    import json
    import uuid
    from datetime import datetime, timedelta, timezone

    with db_session() as conn:
        offer = conn.execute(
            """SELECT o.*, r.title AS request_title, r.mpn, r.urgency, r.delivery_cluster,
                      org.legal_name AS supplier_name
               FROM offers o
               JOIN requests r ON o.request_id = r.id
               JOIN organisations org ON o.supplier_org_id = org.id
               WHERE o.id = ?""",
            (offer_id,),
        ).fetchone()
        if not offer:
            raise HTTPException(status_code=404, detail="Offer not found")

        task_id = f"task-off-{uuid.uuid4().hex[:8]}"
        now = utc_now_iso()
        lead_hours = int(offer["lead_time_hours"] or 24)
        due_date = (datetime.now(timezone.utc) + timedelta(hours=max(4, lead_hours))).date().isoformat()
        priority = "critical" if offer["urgency"] == "production_stopped" else ("high" if offer["urgency"] == "high" else "medium")
        checklist = [
            {"id": "c1", "text": f"Confirm PO & dispatch slot with {offer['supplier_name']}", "done": False},
            {"id": "c2", "text": f"Verify quantity ({offer['quantity_offered']} units) and spec/MPN {offer['mpn'] or 'N/A'}", "done": False},
            {"id": "c3", "text": "Record incoming QA check & GRN on arrival", "done": False},
        ]
        conn.execute(
            """INSERT INTO industrial_tasks
               (id, title, description, category, priority, status, assignee_name, assignee_role,
                department, plant_cluster, linked_request_id, linked_listing_id, checklist_json,
                tags_json, due_date, estimated_mins, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                task_id,
                f"Dispatch & QA: {offer['request_title']}",
                f"Auto-generated from offer {offer_id} ({offer['supplier_name']}, lead time {lead_hours}h).",
                "logistics",
                priority,
                "todo",
                assignee_name,
                "buyer",
                "Procurement & Dispatch",
                offer["delivery_cluster"] or "MIDC Hingna",
                offer["request_id"],
                offer["listing_id"],
                json.dumps(checklist),
                json.dumps(["offer-followup", "qa", "auto"]),
                due_date,
                45,
                now,
                now,
            ),
        )
        log_audit(conn, "system", "buyer", "industrial_task", task_id, "auto_created_from_offer", {"offer_id": offer_id})

    return {"id": task_id, "offer_id": offer_id, "request_id": offer["request_id"], "priority": priority, "due_date": due_date, "status": "todo"}


@router.get("/api/inventory/dead-stock")
def get_dead_stock_inventory(min_age_days: int = Query(default=14, ge=0)):
    """Feature 72: Flag active inventory listings with zero linked matches/offers older than min_age_days."""
    from main import _load_enriched_listings

    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=False)
        offered_ids = {r[0] for r in conn.execute("SELECT DISTINCT listing_id FROM offers WHERE listing_id IS NOT NULL").fetchall()}
        matched_ids = {r[0] for r in conn.execute("SELECT DISTINCT listing_id FROM matches WHERE listing_id IS NOT NULL").fetchall()}

    dead = []
    tied_capital = 0.0
    for item in listings:
        lid = item["id"]
        age = float(item.get("age_days") or 0)
        if age >= min_age_days and lid not in offered_ids and lid not in matched_ids:
            val = float(item.get("quantity") or 0) * float(item.get("unit_price") or 0)
            tied_capital += val
            dead.append({
                "id": lid,
                "mpn": item["mpn"],
                "canonical_name": item["canonical_name"],
                "supplier_name": item["supplier_name"],
                "cluster": item["cluster"],
                "quantity": int(item.get("quantity") or 0),
                "unit_price": item.get("unit_price"),
                "tied_value": round(val, 2),
                "age_days": age,
            })

    dead.sort(key=lambda x: (-x["tied_value"], -x["age_days"]))
    return {
        "min_age_days": min_age_days,
        "dead_stock_count": len(dead),
        "tied_capital_inr": round(tied_capital, 2),
        "items": dead,
    }


class BulkTaskAssignPayload(BaseModel):
    task_ids: list[str] = Field(..., min_length=1)
    assignee_name: str = Field(..., min_length=1)
    department: str | None = None


@router.post("/api/tasks/bulk-assign")
def bulk_assign_tasks(payload: BulkTaskAssignPayload):
    """Feature 73: Atomically reassign multiple industrial tasks to a new owner/department."""
    now = utc_now_iso()
    updated = 0
    with db_session() as conn:
        for tid in payload.task_ids:
            if payload.department:
                cur = conn.execute(
                    "UPDATE industrial_tasks SET assignee_name = ?, department = ?, updated_at = ? WHERE id = ?",
                    (payload.assignee_name.strip(), payload.department.strip(), now, tid),
                )
            else:
                cur = conn.execute(
                    "UPDATE industrial_tasks SET assignee_name = ?, updated_at = ? WHERE id = ?",
                    (payload.assignee_name.strip(), now, tid),
                )
            if cur.rowcount:
                updated += cur.rowcount
                log_audit(conn, "system", "admin", "industrial_task", tid, "bulk_assigned", {"assignee_name": payload.assignee_name, "department": payload.department})
    return {"requested": len(payload.task_ids), "updated": updated, "assignee_name": payload.assignee_name, "department": payload.department}


@router.get("/api/tasks/overdue-digest")
def get_overdue_tasks_digest():
    """Feature 74: Compact shift-handoff digest of overdue and critical open tasks grouped by assignee."""
    from datetime import datetime, timezone

    today = datetime.now(timezone.utc).date().isoformat()
    with db_session() as conn:
        rows = conn.execute(
            """SELECT id, title, priority, status, assignee_name, department, plant_cluster, due_date
               FROM industrial_tasks
               WHERE status != 'done'
                 AND (priority = 'critical' OR (due_date IS NOT NULL AND due_date < ?))
               ORDER BY due_date ASC, priority DESC""",
            (today,),
        ).fetchall()

    grouped: dict[str, list[dict]] = {}
    for r in rows:
        item = dict(r)
        item["is_overdue"] = bool(item.get("due_date") and item["due_date"] < today)
        owner = item.get("assignee_name") or "Unassigned"
        grouped.setdefault(owner, []).append(item)

    return {
        "as_of_date": today,
        "total_flagged": len(rows),
        "overdue_count": sum(1 for r in rows if r["due_date"] and r["due_date"] < today),
        "critical_count": sum(1 for r in rows if r["priority"] == "critical"),
        "by_assignee": grouped,
    }


@router.get("/api/requests/{request_id}/timeline")
def get_request_lifecycle_timeline(request_id: str):
    """Feature 75: Unified chronological timeline of a request across matches, offers, shipments, tasks, and audits."""
    with db_session() as conn:
        req = conn.execute(
            "SELECT id, title, mpn, status, urgency, created_at, updated_at FROM requests WHERE id = ?",
            (request_id,),
        ).fetchone()
        if not req:
            raise HTTPException(status_code=404, detail="Request not found")

        events: list[dict] = [
            {"type": "request_created", "timestamp": req["created_at"], "title": f"Request opened: {req['title']}", "meta": {"status": req["status"], "urgency": req["urgency"]}},
        ]
        for m in conn.execute("SELECT id, listing_id, rank_score, match_type, created_at FROM matches WHERE request_id = ?", (request_id,)).fetchall():
            events.append({"type": "match_found", "timestamp": m["created_at"], "title": f"Matched listing {m['listing_id']} (score {m['rank_score']})", "meta": dict(m)})
        for o in conn.execute("SELECT id, supplier_org_id, quantity_offered, price_optional, status, created_at FROM offers WHERE request_id = ?", (request_id,)).fetchall():
            events.append({"type": "offer", "timestamp": o["created_at"], "title": f"Offer {o['id']} ({o['status']}, qty {o['quantity_offered']})", "meta": dict(o)})
        for s in conn.execute("SELECT id, carrier, tracking_code, status, eta_hours, created_at FROM shipments WHERE request_id = ?", (request_id,)).fetchall():
            events.append({"type": "shipment", "timestamp": s["created_at"], "title": f"Shipment {s['tracking_code']} ({s['status']})", "meta": dict(s)})
        for t in conn.execute("SELECT id, title, status, assignee_name, created_at FROM industrial_tasks WHERE linked_request_id = ?", (request_id,)).fetchall():
            events.append({"type": "task", "timestamp": t["created_at"], "title": f"Task: {t['title']} ({t['status']})", "meta": dict(t)})
        for a in conn.execute("SELECT id, actor_role, action, details_json, timestamp FROM audit_events WHERE entity_type = 'request' AND entity_id = ?", (request_id,)).fetchall():
            events.append({"type": "audit", "timestamp": a["timestamp"], "title": f"Audit: {a['action']} by {a['actor_role']}", "meta": dict(a)})

    events.sort(key=lambda e: e.get("timestamp") or "")
    return {"request_id": request_id, "event_count": len(events), "timeline": events}


class ReleaseReservationPayload(BaseModel):
    reason: str = Field(default="Reservation cancelled or expired")


@router.post("/api/inventory/{listing_id}/release-reservation")
def release_inventory_reservation(listing_id: str, payload: ReleaseReservationPayload = ReleaseReservationPayload()):
    """Feature 76: Release a reserved inventory listing back to active status with audit trail."""
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute(
            "SELECT id, quantity, status FROM inventory_listings WHERE id = ?",
            (listing_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Listing not found")
        if row["status"] != "reserved":
            raise HTTPException(status_code=400, detail=f"Listing status is '{row['status']}', not 'reserved'")
        new_status = "active" if int(row["quantity"] or 0) > 0 else "sold_out"
        conn.execute(
            "UPDATE inventory_listings SET status = ?, updated_at = ? WHERE id = ?",
            (new_status, now, listing_id),
        )
        log_audit(conn, "system", "supplier", "inventory_listing", listing_id, "reservation_released", {"previous_status": "reserved", "new_status": new_status, "reason": payload.reason})
    return {"id": listing_id, "previous_status": "reserved", "status": new_status, "updated_at": now}


@router.get("/api/suppliers/{org_id}/scorecard")
def get_supplier_scorecard(org_id: str):
    """Feature 77: Detailed operational scorecard for a single supplier organisation."""
    from main import _load_enriched_listings

    with db_session() as conn:
        org = conn.execute("SELECT * FROM organisations WHERE id = ?", (org_id,)).fetchone()
        if not org:
            raise HTTPException(status_code=404, detail="Organisation not found")
        listings = [l for l in _load_enriched_listings(conn, include_sold=True) if l.get("supplier_org_id") == org_id]
        offers = conn.execute("SELECT status, lead_time_hours, price_optional FROM offers WHERE supplier_org_id = ?", (org_id,)).fetchall()

    active = [l for l in listings if l.get("status") == "active" and int(l.get("quantity") or 0) > 0]
    fresh = sum(1 for l in active if float(l.get("age_days") or 99) <= 7)
    freshness_pct = round((fresh / len(active)) * 100, 1) if active else 0.0
    total_offers = len(offers)
    accepted = sum(1 for o in offers if o["status"] == "accepted")
    leads = [float(o["lead_time_hours"]) for o in offers if o["lead_time_hours"] is not None]
    avg_lead = round(sum(leads) / len(leads), 1) if leads else None
    rel = float(org["response_reliability"] or 0.0)
    verified = org["verification_status"] == "verified"
    composite = round(min(100.0, rel * 40 + freshness_pct * 0.3 + (20 if verified else 5) + ((accepted / total_offers) * 10 if total_offers else 5)), 1)

    return {
        "org_id": org_id,
        "legal_name": org["legal_name"],
        "cluster": org["cluster"],
        "verification_status": org["verification_status"],
        "response_reliability": rel,
        "median_response_mins": org["median_response_mins"],
        "total_listings": len(listings),
        "active_in_stock_listings": len(active),
        "freshness_7d_pct": freshness_pct,
        "total_offers": total_offers,
        "accepted_offers": accepted,
        "win_rate_pct": round((accepted / total_offers) * 100, 1) if total_offers else 0.0,
        "avg_lead_time_hours": avg_lead,
        "composite_score": composite,
        "tier": "gold" if composite >= 80 else ("silver" if composite >= 60 else "standard"),
    }


@router.get("/api/analytics/cluster-heatmap")
def get_cluster_supply_demand_heatmap():
    """Feature 78: Per-cluster supply vs demand gap ratio comparing active stock units against open requested units."""
    with db_session() as conn:
        supply_rows = conn.execute(
            """SELECT o.cluster, COUNT(l.id) AS active_listings, COALESCE(SUM(l.quantity), 0) AS active_units
               FROM inventory_listings l
               JOIN organisations o ON l.supplier_org_id = o.id
               WHERE l.status = 'active' AND l.quantity > 0
               GROUP BY o.cluster"""
        ).fetchall()
        demand_rows = conn.execute(
            """SELECT delivery_cluster AS cluster, COUNT(id) AS open_requests, COALESCE(SUM(quantity), 0) AS requested_units
               FROM requests
               WHERE status NOT IN ('fulfilled', 'closed')
               GROUP BY delivery_cluster"""
        ).fetchall()

    clusters: dict[str, dict] = {}
    for r in supply_rows:
        c = r["cluster"] or "Unknown"
        clusters.setdefault(c, {"cluster": c, "active_listings": 0, "active_units": 0, "open_requests": 0, "requested_units": 0})
        clusters[c]["active_listings"] = int(r["active_listings"])
        clusters[c]["active_units"] = int(r["active_units"])
    for r in demand_rows:
        c = r["cluster"] or "Unknown"
        clusters.setdefault(c, {"cluster": c, "active_listings": 0, "active_units": 0, "open_requests": 0, "requested_units": 0})
        clusters[c]["open_requests"] = int(r["open_requests"])
        clusters[c]["requested_units"] = int(r["requested_units"])

    items = []
    for data in clusters.values():
        req_u = data["requested_units"]
        sup_u = data["active_units"]
        ratio = round(sup_u / req_u, 2) if req_u > 0 else (None if sup_u == 0 else float(sup_u))
        status = "deficit" if sup_u < req_u else ("tight" if req_u > 0 and sup_u < req_u * 2 else "healthy")
        data["coverage_ratio"] = ratio
        data["balance_status"] = status
        items.append(data)

    items.sort(key=lambda x: (0 if x["balance_status"] == "deficit" else (1 if x["balance_status"] == "tight" else 2), x["cluster"]))
    return {"cluster_count": len(items), "clusters": items}


@router.get("/api/admin/data-quality")
def get_data_quality_audit():
    """Feature 79: Audit listings, parts, and supplier organisations missing critical data or verification."""
    with db_session() as conn:
        missing_price = conn.execute(
            "SELECT id, part_id, supplier_org_id FROM inventory_listings WHERE unit_price IS NULL OR unit_price <= 0"
        ).fetchall()
        missing_bin = conn.execute(
            "SELECT id, part_id, supplier_org_id FROM inventory_listings WHERE bin_location IS NULL OR TRIM(bin_location) = ''"
        ).fetchall()
        missing_mpn = conn.execute(
            "SELECT id, canonical_name, category FROM parts WHERE mpn IS NULL OR TRIM(mpn) = ''"
        ).fetchall()
        unverified_orgs = conn.execute(
            "SELECT id, legal_name, type, verification_status FROM organisations WHERE verification_status != 'verified'"
        ).fetchall()
        total_listings = conn.execute("SELECT COUNT(*) AS c FROM inventory_listings").fetchone()["c"]
        total_parts = conn.execute("SELECT COUNT(*) AS c FROM parts").fetchone()["c"]

    issues = len(missing_price) + len(missing_bin) + len(missing_mpn) + len(unverified_orgs)
    denom = max(1, int(total_listings) * 2 + int(total_parts) + 4)
    score = round(max(0.0, 100.0 - (issues / denom) * 100.0), 1)
    return {
        "quality_score": score,
        "total_issues": issues,
        "missing_price_listings": [dict(r) for r in missing_price],
        "missing_bin_listings": [dict(r) for r in missing_bin],
        "missing_mpn_parts": [dict(r) for r in missing_mpn],
        "unverified_organisations": [dict(r) for r in unverified_orgs],
    }


@router.post("/api/admin/notifications/mark-all-read")
def mark_all_notifications_read(target_role: str | None = Query(default=None)):
    """Feature 80: Bulk mark notifications as read (optionally filtered by target_role)."""
    with db_session() as conn:
        if target_role:
            cur = conn.execute(
                "UPDATE notifications SET is_read = 1 WHERE is_read = 0 AND (target_role = ? OR target_role = 'all')",
                (target_role,),
            )
        else:
            cur = conn.execute("UPDATE notifications SET is_read = 1 WHERE is_read = 0")
        updated = cur.rowcount
        log_audit(conn, "system", target_role or "admin", "notification", "bulk", "mark_all_read", {"updated": updated, "target_role": target_role})
    return {"marked_read": updated, "target_role": target_role or "all"}


@router.get("/api/system/metrics-summary")
def get_system_metrics_summary():
    """Feature 81: Compact JSON telemetry snapshot across inventory, requests, offers, tasks, and alerts."""
    with db_session() as conn:
        def _count(sql: str) -> int:
            return int(conn.execute(sql).fetchone()[0])

        metrics = {
            "timestamp": utc_now_iso(),
            "parts_total": _count("SELECT COUNT(*) FROM parts"),
            "organisations_total": _count("SELECT COUNT(*) FROM organisations"),
            "verified_organisations": _count("SELECT COUNT(*) FROM organisations WHERE verification_status = 'verified'"),
            "listings_active": _count("SELECT COUNT(*) FROM inventory_listings WHERE status = 'active' AND quantity > 0"),
            "listings_zero_stock": _count("SELECT COUNT(*) FROM inventory_listings WHERE quantity = 0 OR status = 'sold_out'"),
            "listings_reserved": _count("SELECT COUNT(*) FROM inventory_listings WHERE status = 'reserved'"),
            "requests_open": _count("SELECT COUNT(*) FROM requests WHERE status NOT IN ('fulfilled', 'closed')"),
            "requests_production_stopped": _count("SELECT COUNT(*) FROM requests WHERE urgency = 'production_stopped' AND status NOT IN ('fulfilled', 'closed')"),
            "offers_total": _count("SELECT COUNT(*) FROM offers"),
            "offers_accepted": _count("SELECT COUNT(*) FROM offers WHERE status = 'accepted'"),
            "shipments_total": _count("SELECT COUNT(*) FROM shipments"),
            "tasks_open": _count("SELECT COUNT(*) FROM industrial_tasks WHERE status != 'done'"),
            "tasks_done": _count("SELECT COUNT(*) FROM industrial_tasks WHERE status = 'done'"),
            "notifications_unread": _count("SELECT COUNT(*) FROM notifications WHERE is_read = 0"),
            "audit_events_total": _count("SELECT COUNT(*) FROM audit_events"),
        }
    return metrics


def _fuzzy_subsequence(needle: str, haystack: str) -> bool:
    """Return True if every char of needle appears in order inside haystack."""
    it = iter(haystack)
    return all(ch in it for ch in needle)


def _score_search_candidate(
    raw_q: str,
    tokens: list[str],
    mpn: str = "",
    title: str = "",
    extra: str = "",
    aliases: str = "",
    extra_terms: list[str] | None = None,
) -> tuple[int, str]:
    """Multi-tier prefix + word-start + token + fuzzy scorer working from 1 character."""
    q = raw_q.lower().strip()
    q_norm = normalize_mpn(q)
    mpn_l = (mpn or "").lower()
    mpn_norm = normalize_mpn(mpn)
    title_l = (title or "").lower()
    aliases_l = (aliases or "").lower()
    extra_l = (extra or "").lower()
    full_blob = f"{mpn_l} {title_l} {aliases_l} {extra_l}"
    title_words = [w for w in title_l.replace("-", " ").replace("/", " ").split() if w]
    alias_words = [w for w in aliases_l.replace("-", " ").replace(",", " ").split() if w]

    if not q:
        return 0, ""

    # 1. Exact MPN match
    if mpn_norm and q_norm and mpn_norm == q_norm:
        return 1000, "Exact MPN"
    # 2. MPN prefix match (e.g. '62', '620', '6205')
    if mpn_norm and q_norm and mpn_norm.startswith(q_norm):
        return 860 - min(40, len(mpn_norm) - len(q_norm)), "MPN prefix"
    if mpn_l and mpn_l.startswith(q):
        return 850, "MPN prefix"
    # 3. Title starts with query (e.g. 'd', 'dee', 'deep')
    if title_l.startswith(q):
        return 740, "Name starts with"
    # 4. Any word in title starts with query (e.g. 'g' -> 'Groove', 'b' -> 'Bearing')
    if any(w.startswith(q) for w in title_words):
        return 680, "Word prefix"
    # 5. Substring inside MPN
    if mpn_l and (q in mpn_l or (q_norm and len(q_norm) >= 2 and q_norm in mpn_norm)):
        return 640, "MPN contains"
    # 6. Alias word prefix or substring
    if any(w.startswith(q) for w in alias_words):
        return 560, "Alias match"
    if q in title_l:
        return 520, "Name match"
    # 7. Multi-token match (e.g. 'deep 620', 'skf bearing')
    if len(tokens) > 1:
        matched = sum(1 for t in tokens if t in full_blob or (normalize_mpn(t) and normalize_mpn(t) in mpn_norm))
        if matched == len(tokens):
            return 590 + min(50, matched * 12), "All keywords"
        if matched > 0:
            return 280 + matched * 60, f"{matched}/{len(tokens)} keywords"
    # 8. Extra metadata (manufacturer, category, supplier, bin, cluster, description)
    extra_words = [w for w in extra_l.replace("-", " ").replace(",", " ").split() if w]
    if any(w.startswith(q) for w in extra_words):
        return 420, "Attribute prefix"
    if q in full_blob:
        return 340, "Keyword match"
    # 9. AI-expanded synonyms (when Gemini semantic search is active)
    if extra_terms:
        for term in extra_terms:
            tl = term.lower().strip()
            if tl and (tl in full_blob or (normalize_mpn(tl) and normalize_mpn(tl) in mpn_norm)):
                return 310, f"AI match: {term}"
    # 10. Lightweight fuzzy subsequence fallback for forgotten middle letters / typos
    if len(q) >= 3 and len(tokens) == 1:
        for w in title_words + alias_words:
            if w.startswith(q[0]) and len(w) <= len(q) + 5 and _fuzzy_subsequence(q, w):
                return 180, "Fuzzy match"
        if mpn_norm and mpn_norm.startswith(q_norm[:1]) and _fuzzy_subsequence(q_norm, mpn_norm):
            return 190, "Fuzzy MPN"

    return 0, ""


@router.get("/api/ai/suggest")
def ai_instant_suggest(
    q: str = Query(default="", max_length=200),
    limit: int = Query(default=20, ge=1, le=50),
    use_ai: bool = Query(default=False),
):
    """Feature 84: Instant keystroke-by-keystroke AI typeahead across parts, requests, tasks & suppliers.

    Works from the very first character ('d', 'g', 'dee', '620', '62') and optionally
    uses Gemini to expand synonyms/intent for natural-language or partial queries.
    """
    import json
    import os
    from main import _load_enriched_listings

    query = (q or "").strip()
    if not query:
        return {
            "query": "",
            "total": 0,
            "ai_used": False,
            "ai_summary": "",
            "expanded_terms": [],
            "counts": {"part": 0, "request": 0, "task": 0, "supplier": 0},
            "results": [],
        }

    tokens = [t for t in query.lower().split() if t]
    expanded_terms: list[str] = []
    ai_used = False
    ai_summary = ""

    # Optional Gemini semantic expansion (never blocks instant local search unless requested)
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if use_ai and len(query) >= 2 and gemini_key and gemini_key != "your_gemini_api_key_here":
        try:
            from gemini_client import generate_json

            prompt = (
                "You are an industrial spare-parts search assistant inside PartBridge.io. "
                "Given a partial or natural-language user query (which may be a prefix like 'dee' or '620' "
                "or a symptom like 'leaking boiler pump'), return strictly JSON with keys:\n"
                "- expanded_terms: array of up to 6 short keywords, part families, or MPN prefixes "
                "that might match in a spare-parts catalog (e.g. ['deep groove', '6205', 'SKF', 'bearing']).\n"
                "- summary: a concise 1-sentence helpful hint explaining what the user is likely looking for.\n"
                "Do not invent supplier stock or prices. Query:\n"
                f"<QUERY>{query}</QUERY>"
            )
            ai_data = generate_json(prompt, timeout=6)
            if isinstance(ai_data, dict):
                raw_terms = ai_data.get("expanded_terms") or []
                expanded_terms = [str(t).strip() for t in raw_terms if str(t).strip()][:6]
                ai_summary = str(ai_data.get("summary") or "").strip()[:220]
                ai_used = True
        except Exception:
            ai_used = False

    candidates: list[dict] = []
    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=True)
        seen_parts: set[str] = set()
        for item in listings:
            lid = item["id"]
            mpn = item.get("mpn") or ""
            name = item.get("canonical_name") or ""
            aliases_raw = item.get("aliases_json") or "[]"
            try:
                aliases_list = json.loads(aliases_raw) if isinstance(aliases_raw, str) else list(aliases_raw)
            except Exception:
                aliases_list = []
            aliases_str = " ".join(str(a) for a in aliases_list)
            extra = " ".join([
                str(item.get("manufacturer") or ""),
                str(item.get("category") or ""),
                str(item.get("supplier_name") or ""),
                str(item.get("cluster") or ""),
                str(item.get("bin_location") or ""),
                str(item.get("description") or ""),
                str(item.get("machine_compatibility") or ""),
            ])
            score, reason = _score_search_candidate(query, tokens, mpn=mpn, title=name, extra=extra, aliases=aliases_str, extra_terms=expanded_terms)
            if score > 0:
                candidates.append({
                    "id": f"part-{lid}",
                    "entity_id": lid,
                    "type": "part",
                    "title": name,
                    "subtitle": f"{item.get('manufacturer') or ''} · {mpn} · {item.get('supplier_name') or ''}".strip(" ·"),
                    "mpn": mpn,
                    "category": item.get("category") or "",
                    "manufacturer": item.get("manufacturer") or "",
                    "quantity": int(item.get("quantity") or 0),
                    "unit_price": item.get("unit_price"),
                    "cluster": item.get("cluster") or "",
                    "status": item.get("status") or "active",
                    "score": score + (10 if int(item.get("quantity") or 0) > 0 else 0),
                    "match_reason": reason,
                })
                seen_parts.add(item.get("part_id") or lid)

        # Also include catalog parts without an active listing so users can always find them
        for p in conn.execute("SELECT id, mpn, canonical_name, manufacturer, category, description, machine_compatibility, aliases_json FROM parts").fetchall():
            if p["id"] in seen_parts:
                continue
            try:
                al = json.loads(p["aliases_json"] or "[]")
            except Exception:
                al = []
            extra = f"{p['manufacturer'] or ''} {p['category'] or ''} {p['description'] or ''} {p['machine_compatibility'] or ''}"
            score, reason = _score_search_candidate(query, tokens, mpn=p["mpn"] or "", title=p["canonical_name"] or "", extra=extra, aliases=" ".join(str(x) for x in al), extra_terms=expanded_terms)
            if score > 0:
                candidates.append({
                    "id": f"cat-{p['id']}",
                    "entity_id": p["id"],
                    "type": "part",
                    "title": p["canonical_name"],
                    "subtitle": f"{p['manufacturer'] or ''} · {p['mpn'] or ''} · Catalog".strip(" ·"),
                    "mpn": p["mpn"] or "",
                    "category": p["category"] or "",
                    "manufacturer": p["manufacturer"] or "",
                    "quantity": 0,
                    "unit_price": None,
                    "cluster": "",
                    "status": "catalog",
                    "score": score - 20,
                    "match_reason": reason,
                })

        for r in conn.execute("SELECT id, title, mpn, manufacturer, category, free_text, urgency, status, delivery_cluster FROM requests").fetchall():
            extra = f"{r['manufacturer'] or ''} {r['category'] or ''} {r['free_text'] or ''} {r['delivery_cluster'] or ''}"
            score, reason = _score_search_candidate(query, tokens, mpn=r["mpn"] or "", title=r["title"] or "", extra=extra, extra_terms=expanded_terms)
            if score > 0:
                candidates.append({
                    "id": f"req-{r['id']}",
                    "entity_id": r["id"],
                    "type": "request",
                    "title": r["title"],
                    "subtitle": f"Request · {r['mpn'] or 'No MPN'} · {r['status']} · {r['delivery_cluster'] or ''}",
                    "mpn": r["mpn"] or "",
                    "category": r["category"] or "",
                    "status": r["status"],
                    "urgency": r["urgency"],
                    "score": score - 40,
                    "match_reason": reason,
                })

        for t in conn.execute("SELECT id, title, description, category, priority, status, assignee_name, department, plant_cluster FROM industrial_tasks").fetchall():
            extra = f"{t['description'] or ''} {t['category'] or ''} {t['assignee_name'] or ''} {t['department'] or ''} {t['plant_cluster'] or ''}"
            score, reason = _score_search_candidate(query, tokens, title=t["title"] or "", extra=extra, extra_terms=expanded_terms)
            if score > 0:
                candidates.append({
                    "id": f"task-{t['id']}",
                    "entity_id": t["id"],
                    "type": "task",
                    "title": t["title"],
                    "subtitle": f"Task · {t['assignee_name'] or 'Unassigned'} · {t['status']}",
                    "status": t["status"],
                    "priority": t["priority"],
                    "score": score - 60,
                    "match_reason": reason,
                })

        for o in conn.execute("SELECT id, legal_name, type, cluster, verification_status FROM organisations").fetchall():
            extra = f"{o['type'] or ''} {o['cluster'] or ''} {o['verification_status'] or ''}"
            score, reason = _score_search_candidate(query, tokens, title=o["legal_name"] or "", extra=extra, extra_terms=expanded_terms)
            if score > 0:
                candidates.append({
                    "id": f"org-{o['id']}",
                    "entity_id": o["id"],
                    "type": "supplier",
                    "title": o["legal_name"],
                    "subtitle": f"{o['type']} · {o['cluster'] or ''} · {o['verification_status']}",
                    "status": o["verification_status"],
                    "score": score - 80,
                    "match_reason": reason,
                })

        for off in conn.execute(
            """SELECT o.id, o.request_id, o.quantity_offered, o.price_optional, o.currency,
                      o.lead_time_hours, o.status, o.message,
                      r.title AS request_title, r.mpn, org.legal_name AS supplier_name
               FROM offers o
               JOIN requests r ON o.request_id = r.id
               JOIN organisations org ON o.supplier_org_id = org.id"""
        ).fetchall():
            extra = f"{off['supplier_name'] or ''} {off['message'] or ''} {off['status'] or ''} offer quote"
            score, reason = _score_search_candidate(query, tokens, mpn=off["mpn"] or "", title=f"Offer: {off['request_title']}", extra=extra, extra_terms=expanded_terms)
            if score > 0:
                price_txt = f"₹{off['price_optional']}" if off["price_optional"] is not None else "Quote pending"
                candidates.append({
                    "id": f"off-{off['id']}",
                    "entity_id": off["id"],
                    "type": "offer",
                    "title": f"Offer for {off['request_title']}",
                    "subtitle": f"{off['supplier_name']} · {off['quantity_offered']} qty · {price_txt} · {off['status']}",
                    "mpn": off["mpn"] or "",
                    "status": off["status"],
                    "score": score - 70,
                    "match_reason": reason,
                })

        for sh in conn.execute(
            """SELECT s.id, s.request_id, s.carrier, s.tracking_code, s.status, s.notes,
                      r.title AS request_title, r.mpn
               FROM shipments s
               LEFT JOIN requests r ON s.request_id = r.id"""
        ).fetchall():
            extra = f"{sh['carrier'] or ''} {sh['tracking_code'] or ''} {sh['status'] or ''} {sh['notes'] or ''} shipment tracking"
            score, reason = _score_search_candidate(query, tokens, mpn=sh["mpn"] or sh["tracking_code"] or "", title=f"Shipment {sh['tracking_code'] or sh['id']}", extra=extra, extra_terms=expanded_terms)
            if score > 0:
                candidates.append({
                    "id": f"shp-{sh['id']}",
                    "entity_id": sh["id"],
                    "type": "shipment",
                    "title": f"Shipment {sh['tracking_code'] or sh['id']}",
                    "subtitle": f"{sh['carrier'] or 'Carrier'} · {sh['status']} · {sh['request_title'] or ''}".strip(" ·"),
                    "mpn": sh["mpn"] or "",
                    "status": sh["status"],
                    "score": score - 75,
                    "match_reason": reason,
                })

    candidates.sort(key=lambda x: (-x["score"], x["title"].lower()))
    counts = {
        "part": sum(1 for c in candidates if c["type"] == "part"),
        "request": sum(1 for c in candidates if c["type"] == "request"),
        "task": sum(1 for c in candidates if c["type"] == "task"),
        "supplier": sum(1 for c in candidates if c["type"] == "supplier"),
        "offer": sum(1 for c in candidates if c["type"] == "offer"),
        "shipment": sum(1 for c in candidates if c["type"] == "shipment"),
    }
    return {
        "query": query,
        "total": len(candidates),
        "ai_used": ai_used,
        "ai_summary": ai_summary,
        "expanded_terms": expanded_terms,
        "counts": counts,
        "results": candidates[:limit],
    }


@router.get("/api/search/hybrid")
def search_hybrid_rrf(
    q: str = Query(default="", max_length=200),
    limit: int = Query(default=20, ge=1, le=50),
    use_ai: bool = Query(default=False),
):
    """Enterprise Hybrid Search (Okapi BM25 + Trigram Jaccard + Prefix + RRF)."""
    import json
    import os
    from hybrid_search import hybrid_rank
    from main import _load_enriched_listings

    query = (q or "").strip()
    if not query:
        return {"query": "", "total": 0, "algorithm": "hybrid_bm25_trigram_rrf_v1", "latency_ms": 0.0, "ai_used": False, "results": []}

    expanded_terms: list[str] = []
    ai_used = False
    ai_summary = ""
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if use_ai and len(query) >= 2 and gemini_key and gemini_key != "your_gemini_api_key_here":
        try:
            from gemini_client import generate_json
            ai_data = generate_json(
                "Return strictly JSON with keys expanded_terms (up to 6 short keywords/MPN prefixes) "
                f"and summary (1 short sentence). Query: <QUERY>{query}</QUERY>",
                timeout=6,
            )
            if isinstance(ai_data, dict):
                expanded_terms = [str(t).strip() for t in (ai_data.get("expanded_terms") or []) if str(t).strip()][:6]
                ai_summary = str(ai_data.get("summary") or "").strip()[:220]
                ai_used = True
        except Exception:
            ai_used = False

    docs: list[dict] = []
    with db_session() as conn:
        for item in _load_enriched_listings(conn, include_sold=True):
            try:
                al = json.loads(item.get("aliases_json") or "[]")
            except Exception:
                al = []
            aliases_str = " ".join(str(a) for a in al)
            docs.append({
                "id": f"part-{item['id']}",
                "entity_id": item["id"],
                "type": "part",
                "title": item.get("canonical_name") or "",
                "mpn": item.get("mpn") or "",
                "aliases": aliases_str,
                "subtitle": f"{item.get('manufacturer') or ''} · {item.get('mpn') or ''} · {item.get('supplier_name') or ''}".strip(" ·"),
                "quantity": int(item.get("quantity") or 0),
                "cluster": item.get("cluster") or "",
                "search_text": f"{item.get('mpn', '')} {item.get('canonical_name', '')} {aliases_str} {item.get('manufacturer', '')} {item.get('category', '')} {item.get('supplier_name', '')} {item.get('description', '')} {item.get('bin_location', '')}",
            })
        for r in conn.execute("SELECT id, title, mpn, category, manufacturer, free_text, status, delivery_cluster FROM requests").fetchall():
            docs.append({
                "id": f"req-{r['id']}",
                "entity_id": r["id"],
                "type": "request",
                "title": r["title"],
                "mpn": r["mpn"] or "",
                "aliases": "",
                "subtitle": f"Request · {r['mpn'] or 'No MPN'} · {r['status']}",
                "status": r["status"],
                "search_text": f"{r['title']} {r['mpn'] or ''} {r['category'] or ''} {r['manufacturer'] or ''} {r['free_text'] or ''} {r['delivery_cluster'] or ''}",
            })
        for t in conn.execute("SELECT id, title, description, category, assignee_name, department, status FROM industrial_tasks").fetchall():
            docs.append({
                "id": f"task-{t['id']}",
                "entity_id": t["id"],
                "type": "task",
                "title": t["title"],
                "mpn": "",
                "aliases": "",
                "subtitle": f"Task · {t['assignee_name'] or 'Unassigned'} · {t['status']}",
                "status": t["status"],
                "search_text": f"{t['title']} {t['description'] or ''} {t['category'] or ''} {t['assignee_name'] or ''} {t['department'] or ''}",
            })

    ranked = hybrid_rank(query, docs, limit=limit, expanded_terms=expanded_terms)
    ranked["ai_used"] = ai_used
    ranked["ai_summary"] = ai_summary
    ranked["expanded_terms"] = expanded_terms
    return ranked


class RefreshTokenPayload(BaseModel):
    refresh_token: str = Field(..., min_length=16)


@router.post("/api/auth/refresh")
def auth_refresh_token(payload: RefreshTokenPayload):
    """Rotate a persisted refresh token and issue a fresh JWT + refresh token pair."""
    from auth import rotate_refresh_session

    with db_session() as conn:
        result = rotate_refresh_session(conn, payload.refresh_token)
        log_audit(conn, "system", "user", "auth_session", result["session_id"], "token_rotated", {})
    return result


@router.post("/api/auth/logout")
def auth_logout(payload: RefreshTokenPayload):
    """Revoke a persisted refresh token session."""
    from auth import revoke_refresh_session

    with db_session() as conn:
        revoked = revoke_refresh_session(conn, payload.refresh_token)
        log_audit(conn, "system", "user", "auth_session", "logout", "token_revoked", {"revoked": revoked})
    return {"revoked": revoked}


@router.get("/api/auth/sessions")
def list_auth_sessions(limit: int = Query(default=25, ge=1, le=100)):
    """List recent auth sessions (metadata only; never returns token hashes)."""
    from auth import ensure_auth_sessions_table

    with db_session() as conn:
        ensure_auth_sessions_table(conn)
        rows = conn.execute(
            """SELECT id, user_id, org_id, role, created_at, expires_at, revoked_at, rotated_from
               FROM auth_sessions ORDER BY created_at DESC LIMIT ?""",
            (limit,),
        ).fetchall()
    return {"count": len(rows), "sessions": [dict(r) for r in rows]}


@router.get("/api/forecasting/demand/{part_id}")
def forecast_part_demand(part_id: str, alpha: float = Query(default=0.1, gt=0.0, lt=1.0)):
    """Compute Croston, SBA, and TSB intermittent-demand forecasts from persisted requests."""
    from forecasting import croston_forecast, sba_forecast, tsb_forecast

    with db_session() as conn:
        part = conn.execute("SELECT id, mpn, canonical_name, category FROM parts WHERE id = ?", (part_id,)).fetchone()
        if not part:
            raise HTTPException(status_code=404, detail="Part not found")
        reqs = conn.execute(
            "SELECT quantity, urgency, created_at FROM requests WHERE part_id = ? OR LOWER(mpn) = LOWER(?) ORDER BY created_at ASC",
            (part_id, part["mpn"] or ""),
        ).fetchall()

    # Build a 12-period demand series anchored on observed request quantities (zero-filled for intermittent baseline)
    series = [0.0] * 12
    for idx, r in enumerate(reqs):
        series[min(11, (idx * 3) % 12)] += float(r["quantity"] or 0)

    return {
        "part": dict(part),
        "observed_requests": len(reqs),
        "series": series,
        "croston": croston_forecast(series, alpha=alpha),
        "sba": sba_forecast(series, alpha=alpha),
        "tsb": tsb_forecast(series, alpha=max(alpha, 0.15), beta=0.15),
    }


@router.get("/api/inventory/optimization")
def get_inventory_optimization(
    lead_time_days: float = Query(default=5.0, gt=0.1),
    criticality: str = Query(default="essential"),
):
    """Compute EOQ, Safety Stock, and VED criticality-based ROP for every active SKU."""
    from forecasting import compute_inventory_policy
    from main import _load_enriched_listings

    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=True)
        req_qty_rows = conn.execute(
            "SELECT LOWER(COALESCE(mpn, '')) AS mpn_l, COALESCE(SUM(quantity), 0) AS q FROM requests GROUP BY mpn_l"
        ).fetchall()
        demand_by_mpn = {r["mpn_l"]: float(r["q"]) for r in req_qty_rows if r["mpn_l"]}

    policies = []
    for item in listings:
        mpn_l = str(item.get("mpn") or "").lower()
        observed_total = demand_by_mpn.get(mpn_l, 0.0)
        avg_daily = max(0.05, observed_total / 30.0) if observed_total > 0 else 0.05
        std_daily = avg_daily * 0.45
        policy = compute_inventory_policy(
            on_hand=int(item.get("quantity") or 0),
            avg_daily_demand=avg_daily,
            std_daily_demand=std_daily,
            lead_time_days=lead_time_days,
            unit_cost=float(item.get("unit_price") or 500.0),
            criticality=criticality,
        )
        policies.append({
            "listing_id": item["id"],
            "mpn": item.get("mpn"),
            "canonical_name": item.get("canonical_name"),
            "cluster": item.get("cluster"),
            **policy,
        })

    policies.sort(key=lambda x: (0 if x["risk_status"] == "stockout" else (1 if x["risk_status"] == "critical_low" else (2 if x["risk_status"] == "reorder_now" else 3)), x["on_hand"]))
    return {
        "total_skus": len(policies),
        "reorder_needed_count": sum(1 for p in policies if p["needs_reorder"]),
        "criticality": criticality,
        "lead_time_days": lead_time_days,
        "items": policies,
    }


@router.post("/api/sourcing/optimize/{request_id}")
def optimize_sourcing_for_request(request_id: str):
    """Run constrained multi-criteria supplier offer allocation optimizer for a request."""
    from forecasting import optimize_supplier_allocation

    with db_session() as conn:
        req = conn.execute(
            "SELECT id, title, mpn, quantity, urgency FROM requests WHERE id = ?",
            (request_id,),
        ).fetchone()
        if not req:
            raise HTTPException(status_code=404, detail="Request not found")
        rows = conn.execute(
            """SELECT o.id, o.supplier_org_id, o.quantity_offered, o.price_optional,
                      o.lead_time_hours, o.status,
                      org.legal_name AS supplier_name, org.response_reliability, org.verification_status
               FROM offers o
               JOIN organisations org ON o.supplier_org_id = org.id
               WHERE o.request_id = ?""",
            (request_id,),
        ).fetchall()

    result = optimize_supplier_allocation(int(req["quantity"] or 1), [dict(r) for r in rows])
    return {"request": dict(req), **result}


@router.get("/api/admin/outbox")
def get_outbox_events(limit: int = Query(default=30, ge=1, le=100)):
    """Inspect transactional outbox delivery and dead-letter status."""
    from outbox import ensure_outbox_table

    with db_session() as conn:
        ensure_outbox_table(conn)
        rows = conn.execute(
            "SELECT * FROM outbox_events ORDER BY created_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    items = [dict(r) for r in rows]
    return {
        "count": len(items),
        "pending": sum(1 for x in items if x["status"] in ("pending", "retry")),
        "delivered": sum(1 for x in items if x["status"] == "delivered"),
        "dead_letter": sum(1 for x in items if x["status"] == "dead_letter"),
        "events": items,
    }


class StockMovementPayload(BaseModel):
    listing_id: str
    movement_type: str = Field(..., pattern="^(receipt|issue|adjustment|reservation|release|transfer_in|transfer_out|return)$")
    qty_delta: int
    reason: str = ""
    reference_type: str | None = None
    reference_id: str | None = None
    idempotency_key: str | None = None


@router.post("/api/inventory/movements")
def post_stock_movement(payload: StockMovementPayload):
    """Apply an atomic, negative-stock-preventing, idempotent stock movement."""
    from data_modernization import record_stock_movement

    with db_session() as conn:
        try:
            res = record_stock_movement(
                conn,
                listing_id=payload.listing_id,
                movement_type=payload.movement_type,
                qty_delta=payload.qty_delta,
                reason=payload.reason,
                reference_type=payload.reference_type,
                reference_id=payload.reference_id,
                idempotency_key=payload.idempotency_key,
            )
            log_audit(conn, "system", "supplier", "stock_movement", res["id"], payload.movement_type, {"qty_delta": payload.qty_delta, "listing_id": payload.listing_id})
            return res
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


@router.get("/api/inventory/movements")
def list_stock_movements(listing_id: str | None = Query(default=None), limit: int = Query(default=50, ge=1, le=200)):
    from data_modernization import apply_enterprise_schema_upgrade

    with db_session() as conn:
        apply_enterprise_schema_upgrade(conn)
        if listing_id:
            rows = conn.execute(
                "SELECT * FROM stock_movements WHERE listing_id = ? ORDER BY created_at DESC LIMIT ?",
                (listing_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM stock_movements ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
    return {"count": len(rows), "movements": [dict(r) for r in rows]}


class PurchaseOrderPayload(BaseModel):
    buyer_org_id: str
    supplier_org_id: str
    po_number: str = Field(..., min_length=2)
    total_amount: float = Field(..., ge=0)
    currency: str = "INR"
    request_id: str | None = None
    offer_id: str | None = None
    idempotency_key: str | None = None
    items: list[dict] = Field(default_factory=list)


@router.post("/api/purchase-orders")
def post_purchase_order(payload: PurchaseOrderPayload):
    """Create a tenant-unique, idempotent Purchase Order."""
    from data_modernization import create_purchase_order

    with db_session() as conn:
        try:
            po = create_purchase_order(
                conn,
                buyer_org_id=payload.buyer_org_id,
                supplier_org_id=payload.supplier_org_id,
                po_number=payload.po_number,
                total_amount=payload.total_amount,
                currency=payload.currency,
                request_id=payload.request_id,
                offer_id=payload.offer_id,
                idempotency_key=payload.idempotency_key,
                items=payload.items,
            )
            log_audit(conn, "system", "buyer", "purchase_order", po["id"], "created", {"po_number": payload.po_number, "total_amount": payload.total_amount})
            return po
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


@router.get("/api/purchase-orders")
def list_purchase_orders(limit: int = Query(default=50, ge=1, le=200)):
    from data_modernization import apply_enterprise_schema_upgrade

    with db_session() as conn:
        apply_enterprise_schema_upgrade(conn)
        rows = conn.execute(
            "SELECT * FROM purchase_orders ORDER BY created_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
        orders = [dict(r) for r in rows]
        for order in orders:
            order["items"] = [dict(item) for item in conn.execute(
                "SELECT * FROM purchase_order_items WHERE po_id = ? ORDER BY id", (order["id"],)
            ).fetchall()]
    return {"count": len(orders), "purchase_orders": orders}


class CatalogImportPayload(BaseModel):
    content: str = Field(..., min_length=1)
    fmt: str = Field(default="csv", pattern="^(csv|json)$")
    column_map: dict[str, str] = Field(default_factory=dict)


@router.post("/api/catalog/import/preview")
def preview_catalog_import(payload: CatalogImportPayload):
    """Preview, validate, normalize, and detect duplicates for a CSV/JSON catalog import."""
    from data_modernization import parse_import_payload, validate_and_import_parts

    try:
        rows = parse_import_payload(payload.content, fmt=payload.fmt)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid {payload.fmt} payload: {exc}") from None
    with db_session() as conn:
        return validate_and_import_parts(conn, rows, column_map=payload.column_map, dry_run=True)


@router.post("/api/catalog/import/commit")
def commit_catalog_import(payload: CatalogImportPayload):
    """Validate and commit valid catalog rows with safe partial rejection."""
    from data_modernization import parse_import_payload, validate_and_import_parts

    try:
        rows = parse_import_payload(payload.content, fmt=payload.fmt)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid {payload.fmt} payload: {exc}") from None
    with db_session() as conn:
        res = validate_and_import_parts(conn, rows, column_map=payload.column_map, dry_run=False)
        log_audit(conn, "system", "admin", "catalog_import", "batch", "committed", {"imported": res["imported_count"], "duplicates": res["duplicate_count"], "errors": res["error_count"]})
        return res


class LogoutAllPayload(BaseModel):
    user_id: str = Field(..., min_length=1)


@router.post("/api/auth/logout-all")
def auth_logout_all_devices(payload: LogoutAllPayload):
    """Revoke every active refresh session for a user (logout from all devices)."""
    from security_rbac import revoke_all_user_sessions

    with db_session() as conn:
        revoked = revoke_all_user_sessions(conn, payload.user_id)
        log_audit(conn, payload.user_id, "user", "auth_session", payload.user_id, "logout_all_devices", {"revoked_count": revoked})
    return {"user_id": payload.user_id, "revoked_sessions": revoked}


@router.get("/api/security/permissions")
def security_permissions_matrix():
    """Return the canonical 10-role RBAC permission matrix and security posture summary."""
    from auth import is_auth_enforced, is_jwt_secret_safe
    from security_rbac import ALL_PERMISSIONS, get_permission_matrix

    return {
        "auth_enforced": is_auth_enforced(),
        "jwt_secret_custom": is_jwt_secret_safe(),
        "permissions": list(ALL_PERMISSIONS),
        "roles": get_permission_matrix(),
    }


def _coerce_attr_value(raw: object) -> object:
    if raw is None:
        return None
    s = str(raw).strip()
    try:
        return float(s)
    except ValueError:
        return s


def _load_universal_docs(conn) -> list[dict]:
    from main import _load_enriched_listings

    attr_map: dict[str, dict] = {}
    for row in conn.execute("SELECT part_id, attribute_key, value FROM part_attributes").fetchall():
        d = attr_map.setdefault(row["part_id"], {})
        d[row["attribute_key"]] = _coerce_attr_value(row["value"])

    docs: list[dict] = []
    seen_parts: set[str] = set()
    for item in _load_enriched_listings(conn, include_sold=True):
        pid = item.get("part_id") or item["id"]
        seen_parts.add(pid)
        docs.append({
            "id": item["id"],
            "part_id": pid,
            "type": "part",
            "mpn": item.get("mpn") or "",
            "title": item.get("canonical_name") or "",
            "manufacturer": item.get("manufacturer") or "",
            "category": item.get("category") or "",
            "supplier_name": item.get("supplier_name") or "",
            "cluster": item.get("cluster") or "",
            "quantity": int(item.get("quantity") or 0),
            "unit_price": item.get("unit_price"),
            "status": item.get("status") or "active",
            "attrs": attr_map.get(pid, {}),
            "search_text": f"{item.get('mpn','')} {item.get('canonical_name','')} {item.get('manufacturer','')} {item.get('category','')} {item.get('supplier_name','')} {item.get('description','')} {item.get('aliases_json','')}",
        })
    for p in conn.execute("SELECT id, mpn, canonical_name, manufacturer, category, description, aliases_json FROM parts").fetchall():
        if p["id"] in seen_parts:
            continue
        docs.append({
            "id": p["id"],
            "part_id": p["id"],
            "type": "part",
            "mpn": p["mpn"] or "",
            "title": p["canonical_name"] or "",
            "manufacturer": p["manufacturer"] or "",
            "category": p["category"] or "",
            "supplier_name": "Catalog Only",
            "cluster": "",
            "quantity": 0,
            "unit_price": None,
            "status": "catalog",
            "attrs": attr_map.get(p["id"], {}),
            "search_text": f"{p['mpn'] or ''} {p['canonical_name'] or ''} {p['manufacturer'] or ''} {p['category'] or ''} {p['description'] or ''} {p['aliases_json'] or ''}",
        })
    return docs


@router.get("/api/search/universal")
def search_universal_industrial(
    q: str = Query(default="", max_length=250),
    manufacturer: str | None = Query(default=None),
    category: str | None = Query(default=None),
    bore_mm: float | None = Query(default=None),
    voltage_v: float | None = Query(default=None),
    pressure_bar: float | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
):
    """Prompt 04: Industrial Universal Search (Exact + Fuzzy + BM25 + RRF + 5-Class Compatibility)."""
    from search_engine import universal_search

    extra_specs = {}
    if bore_mm is not None:
        extra_specs["bore_mm"] = bore_mm
    if voltage_v is not None:
        extra_specs["voltage_v"] = voltage_v
    if pressure_bar is not None:
        extra_specs["pressure_bar"] = pressure_bar

    with db_session() as conn:
        docs = _load_universal_docs(conn)
    return universal_search(
        raw_query=q,
        documents=docs,
        manufacturer_filter=manufacturer,
        category_filter=category,
        extra_specs=extra_specs or None,
        limit=limit,
    )


class CompatibilityCheckPayload(BaseModel):
    query: str = Field(..., min_length=1)
    part_id: str = Field(..., min_length=1)
    specs: dict = Field(default_factory=dict)


@router.post("/api/search/compatibility")
def check_engineering_compatibility(payload: CompatibilityCheckPayload):
    """Evaluate 5-class engineering compatibility between a target query/specs and a candidate part."""
    from search_engine import evaluate_engineering_compatibility, normalize_query

    q_info = normalize_query(payload.query)
    if payload.specs:
        q_info["extracted_specs"] = {**q_info["extracted_specs"], **payload.specs}
    with db_session() as conn:
        part = conn.execute("SELECT id, mpn, canonical_name, manufacturer, category FROM parts WHERE id = ?", (payload.part_id,)).fetchone()
        if not part:
            raise HTTPException(status_code=404, detail="Part not found")
        attrs = {}
        for r in conn.execute("SELECT attribute_key, value FROM part_attributes WHERE part_id = ?", (payload.part_id,)).fetchall():
            attrs[r["attribute_key"]] = _coerce_attr_value(r["value"])
    return {
        "query": payload.query,
        "part": dict(part),
        "candidate_attrs": attrs,
        "compatibility": evaluate_engineering_compatibility(q_info, dict(part), attrs),
    }


@router.get("/api/catalog/duplicates")
def get_duplicate_part_clusters():
    """Manufacturer-aware duplicate material cluster detection (never merges distinct MPN suffixes)."""
    from search_engine import detect_duplicate_part_clusters

    with db_session() as conn:
        parts = [dict(r) for r in conn.execute("SELECT id, mpn, manufacturer, canonical_name, category FROM parts").fetchall()]
    clusters = detect_duplicate_part_clusters(parts)
    return {"total_parts_scanned": len(parts), "cluster_count": len(clusters), "clusters": clusters}


class SearchFeedbackPayload(BaseModel):
    query_text: str = Field(..., min_length=1)
    returned_ids: list[str] = Field(default_factory=list)
    selected_id: str | None = None
    rejected_id: str | None = None
    compatibility_verdict: str | None = None
    latency_ms: float | None = None
    source: str = "universal_search"


@router.post("/api/search/feedback")
def post_search_feedback(payload: SearchFeedbackPayload):
    """Record human-verified search click/compatibility feedback for future LTR training."""
    from search_engine import record_search_feedback

    with db_session() as conn:
        return record_search_feedback(
            conn,
            query_text=payload.query_text,
            returned_ids=payload.returned_ids,
            selected_id=payload.selected_id,
            rejected_id=payload.rejected_id,
            compatibility_verdict=payload.compatibility_verdict,
            latency_ms=payload.latency_ms,
            source=payload.source,
        )


@router.get("/api/search/feedback/stats")
def get_search_feedback_stats():
    from search_engine import ensure_search_tables

    with db_session() as conn:
        ensure_search_tables(conn)
        total = int(conn.execute("SELECT COUNT(*) FROM search_feedback_events").fetchone()[0])
        selected = int(conn.execute("SELECT COUNT(*) FROM search_feedback_events WHERE selected_id IS NOT NULL").fetchone()[0])
        rejected = int(conn.execute("SELECT COUNT(*) FROM search_feedback_events WHERE rejected_id IS NOT NULL").fetchone()[0])
    return {"total_events": total, "with_selection": selected, "with_rejection": rejected}


@router.get("/api/suppliers/intelligence")
def get_suppliers_intelligence():
    """Prompt 05: Bayesian-smoothed reliability scorecards, risk flags, category & cluster coverage."""
    from main import _load_enriched_listings
    from supplier_intelligence import SUPPLIER_ORG_TYPES, compute_supplier_reliability, ensure_supplier_intel_tables

    with db_session() as conn:
        ensure_supplier_intel_tables(conn)
        orgs = [dict(r) for r in conn.execute("SELECT * FROM organisations").fetchall() if r["type"] in SUPPLIER_ORG_TYPES]
        all_offers = [dict(r) for r in conn.execute("SELECT * FROM offers").fetchall()]
        all_listings = _load_enriched_listings(conn, include_sold=True)
        all_certs = [dict(r) for r in conn.execute("SELECT * FROM supplier_certifications").fetchall()]

    cards = []
    region_cov: dict[str, int] = {}
    cat_cov: dict[str, int] = {}
    for org in orgs:
        oid = org["id"]
        o_offers = [o for o in all_offers if o.get("supplier_org_id") == oid]
        o_list = [l for l in all_listings if l.get("supplier_org_id") == oid]
        o_certs = [c for c in all_certs if c.get("org_id") == oid]
        card = compute_supplier_reliability(org, o_offers, o_list, o_certs)
        cards.append(card)
        reg = org.get("cluster") or "Unknown"
        region_cov[reg] = region_cov.get(reg, 0) + 1
        for cat in card["categories"]:
            cat_cov[cat] = cat_cov.get(cat, 0) + 1

    cards.sort(key=lambda c: (-c["performance_score"], -c["reliability_confidence"]))
    return {
        "supplier_count": len(cards),
        "verified_count": sum(1 for c in cards if c["eligibility_class"] == "verified"),
        "region_coverage": region_cov,
        "category_coverage": cat_cov,
        "suppliers": cards,
    }


@router.get("/api/suppliers/duplicates")
def get_duplicate_suppliers():
    """Auditable duplicate supplier detection (GSTIN & normalized legal name; never auto-merges)."""
    from supplier_intelligence import detect_duplicate_suppliers

    with db_session() as conn:
        orgs = [dict(r) for r in conn.execute("SELECT id, legal_name, gst_code, cluster, type FROM organisations").fetchall()]
    clusters = detect_duplicate_suppliers(orgs)
    return {"scanned": len(orgs), "cluster_count": len(clusters), "clusters": clusters}


@router.get("/api/suppliers/recommend/{request_id}")
def recommend_suppliers_endpoint(request_id: str, require_verified: bool = Query(default=False)):
    """Historical RFQ supplier prediction with hard eligibility filters before weighted ranking."""
    from main import _load_enriched_listings
    from supplier_intelligence import (
        SUPPLIER_ORG_TYPES,
        compute_supplier_reliability,
        ensure_supplier_intel_tables,
        recommend_suppliers_for_rfq,
    )

    with db_session() as conn:
        ensure_supplier_intel_tables(conn)
        req = conn.execute("SELECT * FROM requests WHERE id = ?", (request_id,)).fetchone()
        if not req:
            raise HTTPException(status_code=404, detail="Request not found")
        suppliers = [dict(r) for r in conn.execute("SELECT * FROM organisations").fetchall() if r["type"] in SUPPLIER_ORG_TYPES]
        all_reqs = [dict(r) for r in conn.execute("SELECT id, mpn, category, delivery_cluster, status FROM requests").fetchall()]
        all_offers = [dict(r) for r in conn.execute("SELECT * FROM offers").fetchall()]
        all_listings = _load_enriched_listings(conn, include_sold=True)
        all_certs = [dict(r) for r in conn.execute("SELECT * FROM supplier_certifications").fetchall()]

    scorecards = {}
    for sup in suppliers:
        oid = sup["id"]
        scorecards[oid] = compute_supplier_reliability(
            sup,
            [o for o in all_offers if o.get("supplier_org_id") == oid],
            [l for l in all_listings if l.get("supplier_org_id") == oid],
            [c for c in all_certs if c.get("org_id") == oid],
        )
    return recommend_suppliers_for_rfq(
        target_req=dict(req),
        suppliers=suppliers,
        scorecards=scorecards,
        historical_requests=all_reqs,
        historical_offers=all_offers,
        listings=all_listings,
        require_verified=require_verified,
    )


class SupplierRecFeedbackPayload(BaseModel):
    request_id: str
    supplier_org_id: str
    decision: str = Field(..., pattern="^(accepted|rejected|shortlisted)$")
    reason: str = ""


@router.post("/api/suppliers/recommend/feedback")
def post_supplier_recommendation_feedback(payload: SupplierRecFeedbackPayload):
    import uuid
    from supplier_intelligence import MODEL_VERSION, _now_iso, ensure_supplier_intel_tables

    fid = f"srf-{uuid.uuid4().hex[:10]}"
    now = _now_iso()
    with db_session() as conn:
        ensure_supplier_intel_tables(conn)
        conn.execute(
            """INSERT INTO supplier_recommendation_feedback
               (id, request_id, supplier_org_id, decision, reason, model_version, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (fid, payload.request_id, payload.supplier_org_id, payload.decision, payload.reason[:300], MODEL_VERSION, now),
        )
        log_audit(conn, "system", "buyer", "supplier_recommendation", fid, payload.decision, {"request_id": payload.request_id, "supplier_org_id": payload.supplier_org_id})
    return {"id": fid, "decision": payload.decision, "model_version": MODEL_VERSION, "created_at": now}


class SupplierCertPayload(BaseModel):
    cert_type: str = Field(..., min_length=2)
    cert_number: str = ""
    issuer: str = ""
    expires_at: str | None = None


class SupplierCertUpdatePayload(BaseModel):
    cert_type: str = Field(..., min_length=2)
    cert_number: str = ""
    issuer: str = ""
    expires_at: str | None = None


@router.post("/api/suppliers/{org_id}/certifications")
def add_supplier_certification(org_id: str, payload: SupplierCertPayload):
    import uuid
    from supplier_intelligence import _now_iso, ensure_supplier_intel_tables

    cid = f"cert-{uuid.uuid4().hex[:10]}"
    now = _now_iso()
    with db_session() as conn:
        if not conn.execute("SELECT id FROM organisations WHERE id = ?", (org_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Organisation not found")
        ensure_supplier_intel_tables(conn)
        conn.execute(
            """INSERT INTO supplier_certifications
               (id, org_id, cert_type, cert_number, issuer, expires_at, verification_status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)""",
            (cid, org_id, payload.cert_type, payload.cert_number, payload.issuer, payload.expires_at, now),
        )
        log_audit(conn, "system", "admin", "supplier_certification", cid, "added", {"org_id": org_id, "cert_type": payload.cert_type})
    return {"id": cid, "org_id": org_id, "verification_status": "pending", "created_at": now}


@router.get("/api/suppliers/{org_id}/certifications")
def list_supplier_certifications(org_id: str):
    from supplier_intelligence import ensure_supplier_intel_tables

    with db_session() as conn:
        if not conn.execute("SELECT id FROM organisations WHERE id = ?", (org_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Organisation not found")
        ensure_supplier_intel_tables(conn)
        rows = conn.execute(
            "SELECT * FROM supplier_certifications WHERE org_id = ? ORDER BY created_at DESC", (org_id,)
        ).fetchall()
    return {"count": len(rows), "certifications": [dict(row) for row in rows]}


@router.patch("/api/suppliers/{org_id}/certifications/{cert_id}")
def update_supplier_certification(org_id: str, cert_id: str, payload: SupplierCertUpdatePayload):
    from supplier_intelligence import _now_iso, ensure_supplier_intel_tables

    with db_session() as conn:
        ensure_supplier_intel_tables(conn)
        cur = conn.execute(
            """UPDATE supplier_certifications
               SET cert_type = ?, cert_number = ?, issuer = ?, expires_at = ?, verification_status = 'pending'
               WHERE id = ? AND org_id = ?""",
            (payload.cert_type, payload.cert_number, payload.issuer, payload.expires_at, cert_id, org_id),
        )
        if not cur.rowcount:
            raise HTTPException(status_code=404, detail="Certification not found for this supplier")
        log_audit(conn, "system", "admin", "supplier_certification", cert_id, "updated", {"org_id": org_id, "updated_at": _now_iso()})
        row = conn.execute("SELECT * FROM supplier_certifications WHERE id = ?", (cert_id,)).fetchone()
    return dict(row)


class SupplierVerifyCheckPayload(BaseModel):
    check_type: str = Field(..., min_length=2)
    status: str = Field(..., pattern="^(verified|pending|rejected|suspended)$")
    evidence_note: str = ""
    reviewed_by: str = "admin"


@router.post("/api/suppliers/{org_id}/verify-check")
def record_supplier_verification_check(org_id: str, payload: SupplierVerifyCheckPayload):
    import uuid
    from supplier_intelligence import _now_iso, ensure_supplier_intel_tables

    vid = f"ver-{uuid.uuid4().hex[:10]}"
    now = _now_iso()
    with db_session() as conn:
        if not conn.execute("SELECT id FROM organisations WHERE id = ?", (org_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Organisation not found")
        ensure_supplier_intel_tables(conn)
        conn.execute(
            """INSERT INTO supplier_verifications
               (id, org_id, check_type, status, evidence_note, reviewed_by, reviewed_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (vid, org_id, payload.check_type, payload.status, payload.evidence_note[:400], payload.reviewed_by, now),
        )
        log_audit(conn, payload.reviewed_by, "admin", "supplier_verification", vid, payload.status, {"org_id": org_id, "check_type": payload.check_type})
    return {"id": vid, "org_id": org_id, "check_type": payload.check_type, "status": payload.status, "reviewed_at": now}


class RFQCreatePayload(BaseModel):
    buyer_org_id: str
    created_by: str
    title: str = Field(..., min_length=2)
    quantity: int = Field(..., ge=1)
    mpn: str | None = None
    category: str | None = None
    uom: str = "pcs"
    budget_amount: float | None = Field(default=None, ge=0)
    currency: str = "INR"
    delivery_cluster: str | None = None
    required_by: str | None = None
    specs: dict = Field(default_factory=dict)
    idempotency_key: str | None = None


@router.post("/api/procurement/rfqs")
def api_create_rfq(payload: RFQCreatePayload):
    from procurement_engine import create_rfq

    with db_session() as conn:
        return create_rfq(conn, **payload.model_dump())


@router.get("/api/procurement/rfqs")
def api_list_rfqs(limit: int = Query(default=50, ge=1, le=200)):
    from procurement_engine import ensure_procurement_tables

    with db_session() as conn:
        ensure_procurement_tables(conn)
        rows = conn.execute("SELECT * FROM rfq_records ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
    return {"count": len(rows), "rfqs": [dict(r) for r in rows]}


class RFQTransitionPayload(BaseModel):
    target_state: str
    expected_version: int | None = None
    actor_id: str = "system"


@router.post("/api/procurement/rfqs/{rfq_id}/transition")
def api_transition_rfq(rfq_id: str, payload: RFQTransitionPayload):
    from procurement_engine import transition_rfq_state

    with db_session() as conn:
        try:
            return transition_rfq_state(conn, rfq_id, payload.target_state, payload.expected_version, payload.actor_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


class RFQQuotePayload(BaseModel):
    supplier_org_id: str
    unit_price: float = Field(..., ge=0)
    quantity: int = Field(..., ge=1)
    currency: str = "INR"
    tax_rate_pct: float = Field(default=18.0, ge=0)
    freight: float = Field(default=0.0, ge=0)
    handling: float = Field(default=0.0, ge=0)
    other_costs: float = Field(default=0.0, ge=0)
    lead_time_hours: int = Field(default=48, ge=1)
    warranty_months: int = Field(default=12, ge=0)
    payment_terms: str = "Net 30"
    valid_until: str | None = None
    technical_eligible: bool = True
    compliance_eligible: bool = True
    idempotency_key: str | None = None


@router.post("/api/procurement/rfqs/{rfq_id}/quotations")
def api_submit_rfq_quotation(rfq_id: str, payload: RFQQuotePayload):
    from procurement_engine import submit_normalized_quotation

    with db_session() as conn:
        try:
            return submit_normalized_quotation(conn, rfq_id=rfq_id, **payload.model_dump())
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


@router.get("/api/procurement/rfqs/{rfq_id}/compare")
def api_compare_rfq_quotations(rfq_id: str):
    from procurement_engine import ensure_procurement_tables, rank_quotations

    with db_session() as conn:
        ensure_procurement_tables(conn)
        rows = [dict(r) for r in conn.execute("SELECT * FROM rfq_quotations WHERE rfq_id = ?", (rfq_id,)).fetchall()]
    return {"rfq_id": rfq_id, **rank_quotations(rows)}


class ApprovalDecisionPayload(BaseModel):
    approver_id: str
    approver_role: str
    decision: str = Field(..., pattern="^(approved|rejected)$")
    reason: str = ""


@router.post("/api/procurement/approvals/{approval_id}/decide")
def api_decide_approval(approval_id: str, payload: ApprovalDecisionPayload):
    from procurement_engine import decide_approval

    with db_session() as conn:
        try:
            return decide_approval(conn, approval_id, payload.approver_id, payload.approver_role, payload.decision, payload.reason)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


@router.get("/api/procurement/dashboard")
def api_procurement_dashboard():
    from procurement_engine import compute_procurement_dashboard

    with db_session() as conn:
        return compute_procurement_dashboard(conn)


class AssetCreatePayload(BaseModel):
    org_id: str
    asset_code: str = Field(..., min_length=1)
    name: str = Field(..., min_length=2)
    site: str = "MIDC Hingna"
    department: str = "Production"
    category: str = "machinery"
    manufacturer: str | None = None
    model: str | None = None
    serial_number: str | None = None
    criticality: str = Field(default="essential", pattern="^(vital|essential|desirable)$")
    parent_asset_id: str | None = None


@router.post("/api/maintenance/assets")
def api_create_asset(payload: AssetCreatePayload):
    from maintenance_engine import create_asset

    with db_session() as conn:
        return create_asset(conn, **payload.model_dump())


@router.get("/api/maintenance/assets")
def api_list_assets(limit: int = Query(default=100, ge=1, le=500)):
    from maintenance_engine import ensure_maintenance_tables

    with db_session() as conn:
        ensure_maintenance_tables(conn)
        rows = conn.execute("SELECT * FROM cmms_assets ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
    return {"count": len(rows), "assets": [dict(r) for r in rows]}


class AssetPartLinkPayload(BaseModel):
    part_id: str
    mpn: str | None = None
    required_qty: int = Field(default=1, ge=1)
    approval_status: str = Field(default="oem_approved", pattern="^(oem_approved|approved_alternative)$")
    replacement_interval_days: int | None = None
    notes: str = ""


@router.post("/api/maintenance/assets/{asset_id}/parts")
def api_link_asset_part(asset_id: str, payload: AssetPartLinkPayload):
    from maintenance_engine import link_approved_part_to_asset

    with db_session() as conn:
        return link_approved_part_to_asset(conn, asset_id=asset_id, **payload.model_dump())


class WorkOrderCreatePayload(BaseModel):
    org_id: str
    asset_id: str
    title: str = Field(..., min_length=2)
    wo_type: str = Field(default="corrective", pattern="^(preventive|corrective|inspection|emergency|scheduled)$")
    priority: str = Field(default="medium", pattern="^(critical|high|medium|low)$")
    assigned_to: str | None = None
    failure_code: str | None = None
    required_part_id: str | None = None
    required_qty: int = Field(default=0, ge=0)


@router.post("/api/maintenance/work-orders")
def api_create_work_order(payload: WorkOrderCreatePayload):
    from maintenance_engine import create_work_order

    with db_session() as conn:
        try:
            return create_work_order(conn, **payload.model_dump())
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


@router.get("/api/maintenance/work-orders")
def api_list_work_orders(limit: int = Query(default=100, ge=1, le=500)):
    from maintenance_engine import ensure_maintenance_tables

    with db_session() as conn:
        ensure_maintenance_tables(conn)
        rows = conn.execute("SELECT * FROM cmms_work_orders ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
    return {"count": len(rows), "work_orders": [dict(r) for r in rows]}


@router.post("/api/maintenance/work-orders/{work_order_id}/trigger-procurement")
def api_trigger_wo_procurement(work_order_id: str):
    from maintenance_engine import trigger_work_order_procurement

    with db_session() as conn:
        try:
            return trigger_work_order_procurement(conn, work_order_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


class WorkOrderCompletePayload(BaseModel):
    downtime_minutes: int = Field(default=0, ge=0)
    repair_minutes: int = Field(default=0, ge=0)


@router.post("/api/maintenance/work-orders/{work_order_id}/complete")
def api_complete_work_order(work_order_id: str, payload: WorkOrderCompletePayload):
    from maintenance_engine import complete_work_order

    with db_session() as conn:
        try:
            return complete_work_order(conn, work_order_id, payload.downtime_minutes, payload.repair_minutes)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


@router.get("/api/maintenance/analytics")
def api_maintenance_analytics():
    from maintenance_engine import compute_maintenance_analytics

    with db_session() as conn:
        return compute_maintenance_analytics(conn)


@router.get("/api/inventory/abc-xyz")
def api_inventory_abc_xyz(
    a_threshold: float = Query(default=0.80, gt=0.1, lt=1.0),
    b_threshold: float = Query(default=0.95, gt=0.2, lt=1.0),
):
    """Prompt 08: ABC-XYZ classification matrix across live inventory listings."""
    from inventory_intelligence import abc_classify, xyz_classify
    from main import _load_enriched_listings

    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=True)
        req_rows = conn.execute(
            "SELECT LOWER(COALESCE(mpn,'')) AS mpn_l, COALESCE(SUM(quantity), 0) AS q FROM requests GROUP BY mpn_l"
        ).fetchall()
        demand_map = {r["mpn_l"]: float(r["q"]) for r in req_rows if r["mpn_l"]}

    raw_items = []
    for l in listings:
        mpn_l = str(l.get("mpn") or "").lower()
        annual_u = demand_map.get(mpn_l, 0.0) * 12.0 if demand_map.get(mpn_l, 0.0) > 0 else float(l.get("quantity") or 0) * 2.0
        raw_items.append({
            "listing_id": l["id"],
            "mpn": l.get("mpn"),
            "canonical_name": l.get("canonical_name"),
            "cluster": l.get("cluster"),
            "on_hand": int(l.get("quantity") or 0),
            "annual_usage": annual_u,
            "unit_cost": float(l.get("unit_price") or 0.0),
        })

    abc_items = abc_classify(raw_items, a_threshold=a_threshold, b_threshold=b_threshold)
    matrix: dict[str, int] = {}
    out = []
    for it in abc_items:
        mpn_l = str(it.get("mpn") or "").lower()
        d = demand_map.get(mpn_l, 0.0)
        series = [0.0, d, 0.0, 0.0, d * 0.5, 0.0] if d > 0 else [0.0] * 6
        xyz = xyz_classify(series)
        cell = f"{it['abc_class']}{xyz['xyz_class']}"
        matrix[cell] = matrix.get(cell, 0) + 1
        out.append({**it, **xyz, "matrix_cell": cell})

    return {"total_skus": len(out), "matrix_counts": matrix, "items": out}


class BacktestPayload(BaseModel):
    series: list[float] = Field(..., min_length=1)
    min_train: int = Field(default=4, ge=2)


@router.post("/api/inventory/backtest")
def api_inventory_backtest(payload: BacktestPayload):
    """Compare Naive, SES, Croston, SBA, and TSB via rolling-origin backtesting."""
    from inventory_intelligence import backtest_intermittent_models

    return backtest_intermittent_models(payload.series, min_train=payload.min_train)


@router.post("/api/inventory/optimize-budget")
def api_inventory_optimize_budget(
    budget_inr: float = Query(default=50000.0, gt=0),
    criticality: str = Query(default="essential"),
):
    """Criticality-weighted replenishment optimization under a fixed budget cap."""
    from inventory_intelligence import compute_uncertain_rop_and_ss, optimize_budget_replenishment
    from main import _load_enriched_listings

    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=True)
        req_rows = conn.execute(
            "SELECT LOWER(COALESCE(mpn,'')) AS mpn_l, COALESCE(SUM(quantity), 0) AS q FROM requests GROUP BY mpn_l"
        ).fetchall()
        demand_map = {r["mpn_l"]: float(r["q"]) for r in req_rows if r["mpn_l"]}

    cands = []
    for l in listings:
        mpn_l = str(l.get("mpn") or "").lower()
        avg_d = max(0.05, demand_map.get(mpn_l, 0.0) / 30.0)
        pol = compute_uncertain_rop_and_ss(
            on_hand=int(l.get("quantity") or 0),
            mean_daily_demand=avg_d,
            std_daily_demand=avg_d * 0.45,
            mean_lead_time_days=5.0,
            std_lead_time_days=1.2,
            criticality=criticality,
            unit_cost=float(l.get("unit_price") or 500.0),
        )
        cands.append({"listing_id": l["id"], "mpn": l.get("mpn"), "canonical_name": l.get("canonical_name"), **pol})
    return optimize_budget_replenishment(cands, budget_inr=budget_inr)


@router.get("/api/inventory/transfers")
def api_inventory_transfers(min_surplus: int = Query(default=3, ge=1)):
    """Suggest inter-warehouse rebalancing transfers from surplus to deficit clusters."""
    from inventory_intelligence import suggest_inter_warehouse_transfers
    from main import _load_enriched_listings

    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=True)
    transfers = suggest_inter_warehouse_transfers(listings, min_surplus=min_surplus)
    return {"transfer_count": len(transfers), "suggestions": transfers}


@router.get("/api/spend/intelligence")
def api_spend_intelligence():
    """Prompt 09: Reconciled spend by supplier, category, site, contract vs maverick & HHI."""
    from spend_intelligence import compute_spend_intelligence

    with db_session() as conn:
        return compute_spend_intelligence(conn)


@router.get("/api/spend/consolidation")
def api_spend_consolidation():
    """Category-level supplier consolidation opportunities requiring human review."""
    from main import _load_enriched_listings
    from spend_intelligence import find_consolidation_opportunities

    with db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=False)
    opps = find_consolidation_opportunities(listings)
    return {"opportunity_count": len(opps), "opportunities": opps}


@router.get("/api/spend/vendor-risks")
def api_spend_vendor_risks():
    """Explainable rule-based vendor & contract expiry risk monitoring."""
    from spend_intelligence import compute_vendor_risks

    with db_session() as conn:
        return compute_vendor_risks(conn)


class ContractCreatePayload(BaseModel):
    org_id: str
    supplier_org_id: str
    contract_number: str = Field(..., min_length=2)
    title: str = Field(..., min_length=2)
    valid_from: str
    valid_until: str
    currency: str = "INR"
    is_preferred: bool = True
    items: list[dict] = Field(default_factory=list)


@router.post("/api/spend/contracts")
def api_create_contract(payload: ContractCreatePayload):
    from spend_intelligence import create_vendor_contract

    with db_session() as conn:
        return create_vendor_contract(conn, **payload.model_dump())


@router.get("/api/spend/contract-variance")
def api_contract_variance(
    supplier_org_id: str,
    mpn: str,
    quoted_unit_price: float = Query(..., ge=0),
):
    from spend_intelligence import check_contract_price_variance

    with db_session() as conn:
        return check_contract_price_variance(conn, supplier_org_id, mpn, quoted_unit_price)


class DocumentExtractPayload(BaseModel):
    raw_text: str = Field(..., min_length=1)
    filename: str = "document.txt"
    page: int = Field(default=1, ge=1)
    use_gemini: bool = False


@router.post("/api/ai/document/extract")
def api_ai_document_extract(payload: DocumentExtractPayload):
    """Prompt 10: Structured extraction with provenance, injection defense, and deterministic fallback."""
    from multimodal_ai import extract_document_evidence, record_ai_eval_event

    res = extract_document_evidence(
        raw_text=payload.raw_text,
        filename=payload.filename,
        page=payload.page,
        use_gemini=payload.use_gemini,
    )
    with db_session() as conn:
        record_ai_eval_event(
            conn,
            workflow="document_extract",
            engine_used=res["engine_used"],
            latency_ms=res["latency_ms"],
            confidence=res["avg_confidence"],
            fallback_triggered=res["engine_used"] == "deterministic_fallback",
            source_doc=payload.filename,
        )
    return res


@router.get("/api/ai/assistant/tools")
def api_ai_assistant_tools():
    from multimodal_ai import ALLOWED_ASSISTANT_TOOLS, MODEL_VERSION

    return {"model_version": MODEL_VERSION, "tools": ALLOWED_ASSISTANT_TOOLS}


class AssistantQueryPayload(BaseModel):
    question: str = Field(..., min_length=1)
    actor_role: str = "buyer"
    org_id: str | None = None
    requested_tool: str | None = None


@router.post("/api/ai/assistant")
def api_ai_assistant(payload: AssistantQueryPayload):
    """Secure allowlisted procurement AI assistant with RBAC & HITL proposal gates."""
    from auth import is_auth_enforced
    from multimodal_ai import run_secure_assistant

    with db_session() as conn:
        return run_secure_assistant(
            conn,
            question=payload.question,
            actor_role=payload.actor_role,
            org_id=payload.org_id,
            requested_tool=payload.requested_tool,
            enforce_rbac=is_auth_enforced(),
        )


@router.get("/api/ai/evaluation/metrics")
def api_ai_eval_metrics():
    from multimodal_ai import compute_ai_eval_metrics

    with db_session() as conn:
        return compute_ai_eval_metrics(conn)


class AIEvalFeedbackPayload(BaseModel):
    workflow: str = "document_extract"
    engine_used: str = "deterministic_fallback"
    latency_ms: float = 0.0
    confidence: float | None = None
    human_corrected: bool = False
    fallback_triggered: bool = False
    source_doc: str | None = None
    notes: str = ""


@router.post("/api/ai/evaluation/feedback")
def api_ai_eval_feedback(payload: AIEvalFeedbackPayload):
    from multimodal_ai import record_ai_eval_event

    with db_session() as conn:
        return record_ai_eval_event(conn, **payload.model_dump())


@router.get("/api/erp/connectors")
def api_erp_connectors():
    """Prompt 11: Safe, secret-free readiness matrix for all 4 ERP/accounting adapters."""
    from erp_gateway import ADAPTERS

    return {"connectors": [adapter.readiness() for adapter in ADAPTERS.values()]}


class ERPSyncPayload(BaseModel):
    entity_type: str = Field(..., pattern="^(supplier|item|purchase_order)$")
    canonical: dict
    idempotency_key: str | None = None
    existing_external_amount: float | None = None


@router.post("/api/erp/sync/{provider}")
def api_erp_sync(provider: str, payload: ERPSyncPayload):
    from erp_gateway import sync_canonical_entity

    with db_session() as conn:
        try:
            return sync_canonical_entity(
                conn,
                provider=provider,
                entity_type=payload.entity_type,
                canonical=payload.canonical,
                idempotency_key=payload.idempotency_key,
                existing_external_amount=payload.existing_external_amount,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


@router.get("/api/erp/logs")
def api_erp_logs(limit: int = Query(default=50, ge=1, le=200)):
    from erp_gateway import ensure_erp_tables

    with db_session() as conn:
        ensure_erp_tables(conn)
        rows = conn.execute("SELECT * FROM erp_sync_logs ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
    return {"count": len(rows), "logs": [dict(r) for r in rows]}


class ERPReconcilePayload(BaseModel):
    po_amount: float = Field(..., ge=0)
    grn_amount: float = Field(..., ge=0)
    invoice_amount: float = Field(..., ge=0)
    tolerance: float = Field(default=0.01, ge=0)
    currency_po: str = "INR"
    currency_invoice: str = "INR"


@router.post("/api/erp/reconcile")
def api_erp_reconcile(payload: ERPReconcilePayload):
    from erp_gateway import reconcile_po_grn_invoice

    return reconcile_po_grn_invoice(**payload.model_dump())


@router.get("/api/health/live")
def api_health_live():
    """Prompt 14: Kubernetes/Docker liveness probe."""
    return {"status": "alive", "timestamp": utc_now_iso()}


@router.get("/api/health/ready")
def api_health_ready():
    """Prompt 14: Readiness probe verifying live database connectivity."""
    try:
        with db_session() as conn:
            conn.execute("SELECT 1").fetchone()
        return {"status": "ready", "database": "ok", "timestamp": utc_now_iso()}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}") from None


@router.get("/metrics")
def api_prometheus_metrics():
    """Prompt 14: Prometheus text exposition metrics (0.0.4)."""
    from fastapi.responses import PlainTextResponse
    from observability import render_prometheus_metrics

    with db_session() as conn:
        body = render_prometheus_metrics(conn)
    return PlainTextResponse(content=body, media_type="text/plain; version=0.0.4")
