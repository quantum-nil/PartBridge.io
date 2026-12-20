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
