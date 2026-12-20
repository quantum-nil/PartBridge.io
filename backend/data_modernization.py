"""Database Modernization Helpers: Canonical Schema Upgrade, Stock Ledger, POs & Validated Imports.

Works identically on SQLite (local dev) and PostgreSQL (production) with:
- Idempotent, non-destructive additive schema upgrades & composite indexes
- Transaction-safe stock movement ledger preventing negative inventory
- Idempotent Purchase Order creation preventing duplicate PO numbers
- Validated CSV/JSON/material-master import pipeline with column mapping,
  duplicate detection, dry-run preview, and per-row error reporting
"""

from __future__ import annotations

import csv
import io
import json
import uuid
from datetime import datetime, timezone
from typing import Any

from matching import normalize_mpn


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def apply_enterprise_schema_upgrade(conn: Any) -> dict[str, Any]:
    """Idempotently create missing canonical enterprise tables & secondary indexes."""
    statements = [
        """CREATE TABLE IF NOT EXISTS stock_movements (
            id TEXT PRIMARY KEY,
            org_id TEXT NOT NULL,
            listing_id TEXT NOT NULL,
            part_id TEXT NOT NULL,
            movement_type TEXT NOT NULL,
            qty_delta INTEGER NOT NULL,
            qty_before INTEGER NOT NULL,
            qty_after INTEGER NOT NULL CHECK (qty_after >= 0),
            unit_cost REAL,
            reference_type TEXT,
            reference_id TEXT,
            idempotency_key TEXT UNIQUE,
            actor_id TEXT NOT NULL DEFAULT 'system',
            reason TEXT,
            created_at TEXT NOT NULL
        )""",
        """CREATE TABLE IF NOT EXISTS purchase_orders (
            id TEXT PRIMARY KEY,
            po_number TEXT NOT NULL,
            buyer_org_id TEXT NOT NULL,
            supplier_org_id TEXT NOT NULL,
            request_id TEXT,
            offer_id TEXT,
            currency TEXT NOT NULL DEFAULT 'INR',
            total_amount REAL NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
            status TEXT NOT NULL DEFAULT 'draft',
            idempotency_key TEXT UNIQUE,
            approved_by TEXT,
            approved_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (buyer_org_id, po_number)
        )""",
        """CREATE TABLE IF NOT EXISTS purchase_order_items (
            id TEXT PRIMARY KEY,
            po_id TEXT NOT NULL REFERENCES purchase_orders(id),
            part_id TEXT,
            mpn TEXT,
            description TEXT NOT NULL,
            quantity INTEGER NOT NULL CHECK (quantity > 0),
            uom TEXT NOT NULL DEFAULT 'pcs',
            unit_price REAL NOT NULL CHECK (unit_price >= 0),
            line_total REAL NOT NULL CHECK (line_total >= 0)
        )""",
        """CREATE TABLE IF NOT EXISTS assets (
            id TEXT PRIMARY KEY,
            org_id TEXT NOT NULL,
            asset_code TEXT NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'general',
            criticality TEXT NOT NULL DEFAULT 'essential',
            status TEXT NOT NULL DEFAULT 'operational',
            created_at TEXT NOT NULL,
            UNIQUE (org_id, asset_code)
        )""",
        "CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events (entity_type, entity_id)",
        "CREATE INDEX IF NOT EXISTS idx_requests_buyer_status ON requests (buyer_org_id, status)",
        "CREATE INDEX IF NOT EXISTS idx_offers_supplier_status ON offers (supplier_org_id, status)",
        "CREATE INDEX IF NOT EXISTS idx_inventory_org_part ON inventory_listings (supplier_org_id, part_id)",
        "CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON industrial_tasks (due_date)",
        "CREATE INDEX IF NOT EXISTS idx_notifications_role_read ON notifications (target_role, is_read)",
        "CREATE INDEX IF NOT EXISTS idx_stock_movements_listing ON stock_movements (listing_id, created_at)",
        "CREATE INDEX IF NOT EXISTS idx_stock_movements_part ON stock_movements (part_id, created_at)",
    ]
    for stmt in statements:
        conn.execute(stmt)
    return {"statements_applied": len(statements), "status": "ok"}


def record_stock_movement(
    conn: Any,
    listing_id: str,
    movement_type: str,
    qty_delta: int,
    actor_id: str = "system",
    reason: str = "",
    reference_type: str | None = None,
    reference_id: str | None = None,
    idempotency_key: str | None = None,
    allow_negative: bool = False,
) -> dict[str, Any]:
    """Atomically apply a stock movement and persist an immutable ledger entry."""
    apply_enterprise_schema_upgrade(conn)
    if idempotency_key:
        existing = conn.execute(
            "SELECT * FROM stock_movements WHERE idempotency_key = ?",
            (idempotency_key,),
        ).fetchone()
        if existing:
            return {"duplicate_ignored": True, **dict(existing)}

    listing = conn.execute(
        "SELECT id, supplier_org_id, part_id, quantity, unit_price FROM inventory_listings WHERE id = ?",
        (listing_id,),
    ).fetchone()
    if not listing:
        raise ValueError(f"Listing '{listing_id}' not found")

    qty_before = int(listing["quantity"] or 0)
    qty_after = qty_before + int(qty_delta)
    if qty_after < 0 and not allow_negative:
        raise ValueError(f"Negative inventory rejected: {qty_before} + ({qty_delta}) = {qty_after}")

    now = _now_iso()
    new_status = "sold_out" if qty_after == 0 else "active"
    # Atomic update guard against concurrent negative stock
    if not allow_negative and qty_delta < 0:
        cur = conn.execute(
            "UPDATE inventory_listings SET quantity = quantity + ?, status = ?, updated_at = ? WHERE id = ? AND quantity + ? >= 0",
            (int(qty_delta), new_status, now, listing_id, int(qty_delta)),
        )
        if not cur.rowcount:
            raise ValueError("Concurrent stock conflict: insufficient quantity available")
    else:
        conn.execute(
            "UPDATE inventory_listings SET quantity = ?, status = ?, updated_at = ? WHERE id = ?",
            (qty_after, new_status, now, listing_id),
        )

    mv_id = f"mov-{uuid.uuid4().hex[:10]}"
    conn.execute(
        """INSERT INTO stock_movements
           (id, org_id, listing_id, part_id, movement_type, qty_delta, qty_before, qty_after,
            unit_cost, reference_type, reference_id, idempotency_key, actor_id, reason, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            mv_id,
            listing["supplier_org_id"],
            listing_id,
            listing["part_id"],
            movement_type,
            int(qty_delta),
            qty_before,
            qty_after,
            listing["unit_price"],
            reference_type,
            reference_id,
            idempotency_key,
            actor_id,
            reason[:300],
            now,
        ),
    )
    return {
        "duplicate_ignored": False,
        "id": mv_id,
        "listing_id": listing_id,
        "movement_type": movement_type,
        "qty_delta": int(qty_delta),
        "qty_before": qty_before,
        "qty_after": qty_after,
        "status": new_status,
        "created_at": now,
    }


def create_purchase_order(
    conn: Any,
    buyer_org_id: str,
    supplier_org_id: str,
    po_number: str,
    total_amount: float,
    currency: str = "INR",
    request_id: str | None = None,
    offer_id: str | None = None,
    idempotency_key: str | None = None,
    items: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Create a tenant-unique, idempotent Purchase Order."""
    apply_enterprise_schema_upgrade(conn)
    if total_amount < 0:
        raise ValueError("PO total_amount must be >= 0")

    if idempotency_key:
        existing = conn.execute(
            "SELECT * FROM purchase_orders WHERE idempotency_key = ?",
            (idempotency_key,),
        ).fetchone()
        if existing:
            return {"duplicate_ignored": True, **dict(existing)}

    dup_num = conn.execute(
        "SELECT id FROM purchase_orders WHERE buyer_org_id = ? AND po_number = ?",
        (buyer_org_id, po_number.strip()),
    ).fetchone()
    if dup_num:
        raise ValueError(f"Duplicate PO number '{po_number}' for buyer organisation '{buyer_org_id}'")

    po_id = f"po-{uuid.uuid4().hex[:10]}"
    now = _now_iso()
    normalized_items = []
    for item in items or []:
        quantity = int(item.get("quantity", 0))
        unit_price = float(item.get("unit_price", -1))
        description = str(item.get("description", "")).strip()
        if quantity < 1 or unit_price < 0 or not description:
            raise ValueError("Each PO line needs a description, positive quantity, and non-negative unit price")
        normalized_items.append((f"poi-{uuid.uuid4().hex[:10]}", po_id, item.get("part_id"), item.get("mpn"), description, quantity, item.get("uom", "pcs"), unit_price, round(quantity * unit_price, 2)))
    if normalized_items and abs(sum(row[8] for row in normalized_items) - float(total_amount)) > 0.01:
        raise ValueError("PO total must equal the sum of its line items")
    status = "pending_approval" if float(total_amount) >= 50000.0 else "draft"
    conn.execute(
        """INSERT INTO purchase_orders
           (id, po_number, buyer_org_id, supplier_org_id, request_id, offer_id, currency, total_amount, status, idempotency_key, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (po_id, po_number.strip(), buyer_org_id, supplier_org_id, request_id, offer_id, currency, round(float(total_amount), 2), status, idempotency_key, now, now),
    )
    for row in normalized_items:
        conn.execute(
            """INSERT INTO purchase_order_items
               (id, po_id, part_id, mpn, description, quantity, uom, unit_price, line_total)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""", row,
        )
    return {
        "duplicate_ignored": False,
        "id": po_id,
        "po_number": po_number.strip(),
        "buyer_org_id": buyer_org_id,
        "supplier_org_id": supplier_org_id,
        "total_amount": round(float(total_amount), 2),
        "currency": currency,
        "status": status,
        "created_at": now,
        "items": [{"id": row[0], "description": row[4], "quantity": row[5], "uom": row[6], "unit_price": row[7], "line_total": row[8]} for row in normalized_items],
    }


def parse_import_payload(content: str, fmt: str = "csv") -> list[dict[str, Any]]:
    """Parse CSV or JSON text into row dicts."""
    fmt_l = fmt.lower().strip()
    if fmt_l == "json":
        parsed = json.loads(content)
        if not isinstance(parsed, list):
            raise ValueError("JSON import payload must be a list of objects")
        return [dict(r) for r in parsed if isinstance(r, dict)]
    reader = csv.DictReader(io.StringIO(content.strip()))
    return [dict(row) for row in reader]


def validate_and_import_parts(
    conn: Any,
    rows: list[dict[str, Any]],
    column_map: dict[str, str] | None = None,
    dry_run: bool = True,
) -> dict[str, Any]:
    """Validate, normalize, deduplicate, and optionally persist catalog parts."""
    cmap = column_map or {}
    existing_mpns = {
        normalize_mpn(r["mpn"])
        for r in conn.execute("SELECT mpn FROM parts").fetchall()
        if r["mpn"]
    }
    seen_batch: set[str] = set()
    valid_rows: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []
    duplicates: list[dict[str, Any]] = []

    def _get(row: dict[str, Any], target: str, default: str = "") -> str:
        src_col = cmap.get(target, target)
        val = row.get(src_col)
        return str(val).strip() if val is not None else default

    for idx, row in enumerate(rows, start=1):
        mpn = _get(row, "mpn")
        name = _get(row, "canonical_name") or _get(row, "name")
        category = _get(row, "category") or "General"
        manufacturer = _get(row, "manufacturer") or "Unknown"
        desc = _get(row, "description")

        if not mpn or not name:
            errors.append({"row": idx, "error": "Missing required 'mpn' or 'canonical_name'", "raw": row})
            continue
        norm = normalize_mpn(mpn)
        if norm in existing_mpns or norm in seen_batch:
            duplicates.append({"row": idx, "mpn": mpn, "reason": "Duplicate normalized MPN"})
            continue
        seen_batch.add(norm)
        valid_rows.append({
            "row": idx,
            "mpn": mpn,
            "canonical_name": name,
            "category": category,
            "manufacturer": manufacturer,
            "description": desc,
        })

    imported = 0
    if not dry_run:
        now = _now_iso()
        for item in valid_rows:
            pid = f"part-imp-{uuid.uuid4().hex[:8]}"
            conn.execute(
                """INSERT INTO parts (id, category, canonical_name, manufacturer, mpn, description, machine_compatibility, aliases_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, '', '[]', ?)""",
                (pid, item["category"], item["canonical_name"], item["manufacturer"], item["mpn"], item["description"], now),
            )
            imported += 1

    return {
        "dry_run": dry_run,
        "total_rows": len(rows),
        "valid_count": len(valid_rows),
        "duplicate_count": len(duplicates),
        "error_count": len(errors),
        "imported_count": imported,
        "preview": valid_rows[:25],
        "duplicates": duplicates[:25],
        "errors": errors[:25],
    }
