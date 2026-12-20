"""PartBridge.io Maintenance-Linked Procurement & CMMS Engine (Prompt 07).

Independently implements UpKeep / IBM Maximo-inspired maintenance workflows:
- Asset master with hierarchy (parent_asset_id), multi-site support, VED criticality
- Explicit Asset-to-Part approved BOM mappings (never assumes unverified substitutes)
- Maintenance work orders (preventive, corrective, inspection, emergency, scheduled)
- Automated stock-shortage detection & linked RFQ generation + transactional outbox events
- Business-calendar-aware SLA deadline calculation
- Descriptive failure analytics with strict data-sufficiency guard for MTBF & MTTR
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from outbox import enqueue_event
from procurement_engine import create_rfq

WORK_ORDER_TYPES = ("preventive", "corrective", "inspection", "emergency", "scheduled")
CRITICALITIES = ("vital", "essential", "desirable")

SLA_HOURS_BY_PRIORITY = {
    "critical": 4,
    "high": 12,
    "medium": 48,
    "low": 120,
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def ensure_maintenance_tables(conn: Any) -> None:
    """Idempotently create CMMS tables compatible with both SQLite and PostgreSQL."""
    conn.execute(
        """CREATE TABLE IF NOT EXISTS cmms_assets (
            id TEXT PRIMARY KEY,
            org_id TEXT NOT NULL,
            parent_asset_id TEXT,
            asset_code TEXT NOT NULL,
            name TEXT NOT NULL,
            site TEXT NOT NULL DEFAULT 'MIDC Hingna',
            department TEXT NOT NULL DEFAULT 'Production',
            category TEXT NOT NULL DEFAULT 'machinery',
            manufacturer TEXT,
            model TEXT,
            serial_number TEXT,
            criticality TEXT NOT NULL DEFAULT 'essential' CHECK (criticality IN ('vital','essential','desirable')),
            operational_status TEXT NOT NULL DEFAULT 'operational',
            installed_at TEXT,
            warranty_until TEXT,
            created_at TEXT NOT NULL,
            UNIQUE (org_id, asset_code)
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS asset_part_requirements (
            id TEXT PRIMARY KEY,
            asset_id TEXT NOT NULL,
            part_id TEXT NOT NULL,
            mpn TEXT,
            required_qty INTEGER NOT NULL DEFAULT 1 CHECK (required_qty > 0),
            approval_status TEXT NOT NULL DEFAULT 'oem_approved' CHECK (approval_status IN ('oem_approved','approved_alternative')),
            replacement_interval_days INTEGER,
            notes TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS cmms_work_orders (
            id TEXT PRIMARY KEY,
            org_id TEXT NOT NULL,
            asset_id TEXT NOT NULL,
            title TEXT NOT NULL,
            wo_type TEXT NOT NULL CHECK (wo_type IN ('preventive','corrective','inspection','emergency','scheduled')),
            priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical','high','medium','low')),
            status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','awaiting_parts','in_progress','completed','cancelled')),
            assigned_to TEXT,
            failure_code TEXT,
            downtime_minutes INTEGER NOT NULL DEFAULT 0 CHECK (downtime_minutes >= 0),
            repair_minutes INTEGER NOT NULL DEFAULT 0 CHECK (repair_minutes >= 0),
            required_part_id TEXT,
            required_qty INTEGER NOT NULL DEFAULT 0 CHECK (required_qty >= 0),
            linked_rfq_id TEXT,
            sla_due_at TEXT,
            created_at TEXT NOT NULL,
            completed_at TEXT
        )"""
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_cmms_assets_org ON cmms_assets (org_id, criticality)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_cmms_wo_org_status ON cmms_work_orders (org_id, status)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_cmms_wo_asset ON cmms_work_orders (asset_id, created_at)")


def compute_sla_deadline(priority: str, criticality: str = "essential", wo_type: str = "corrective") -> str:
    """Business-calendar-aware SLA deadline (24x7 for emergency/vital, else skips Sunday)."""
    base_h = SLA_HOURS_BY_PRIORITY.get(priority.lower(), 48)
    if criticality.lower() == "vital":
        base_h = min(base_h, 8)
    now = datetime.now(timezone.utc)
    if wo_type == "emergency" or criticality.lower() == "vital":
        return (now + timedelta(hours=base_h)).isoformat()

    remaining = float(base_h)
    cur = now
    while remaining > 0:
        cur += timedelta(hours=1)
        # Skip Sundays (weekday == 6) for non-emergency / non-vital work orders
        if cur.weekday() != 6:
            remaining -= 1.0
    return cur.isoformat()


def create_asset(
    conn: Any,
    org_id: str,
    asset_code: str,
    name: str,
    site: str = "MIDC Hingna",
    department: str = "Production",
    category: str = "machinery",
    manufacturer: str | None = None,
    model: str | None = None,
    serial_number: str | None = None,
    criticality: str = "essential",
    parent_asset_id: str | None = None,
) -> dict[str, Any]:
    ensure_maintenance_tables(conn)
    aid = f"ast-{uuid.uuid4().hex[:10]}"
    now = _now_iso()
    conn.execute(
        """INSERT INTO cmms_assets
           (id, org_id, parent_asset_id, asset_code, name, site, department, category,
            manufacturer, model, serial_number, criticality, operational_status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'operational', ?)""",
        (aid, org_id, parent_asset_id, asset_code.strip(), name.strip(), site, department, category, manufacturer, model, serial_number, criticality, now),
    )
    enqueue_event(conn, "asset.created", "asset", aid, {"asset_code": asset_code, "org_id": org_id}, idempotency_key=f"asset-created:{aid}")
    return {"id": aid, "org_id": org_id, "asset_code": asset_code.strip(), "name": name.strip(), "criticality": criticality, "created_at": now}


def link_approved_part_to_asset(
    conn: Any,
    asset_id: str,
    part_id: str,
    mpn: str | None = None,
    required_qty: int = 1,
    approval_status: str = "oem_approved",
    replacement_interval_days: int | None = None,
    notes: str = "",
) -> dict[str, Any]:
    ensure_maintenance_tables(conn)
    lid = f"apr-bom-{uuid.uuid4().hex[:8]}"
    now = _now_iso()
    conn.execute(
        """INSERT INTO asset_part_requirements
           (id, asset_id, part_id, mpn, required_qty, approval_status, replacement_interval_days, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (lid, asset_id, part_id, mpn, int(required_qty), approval_status, replacement_interval_days, notes[:300], now),
    )
    return {"id": lid, "asset_id": asset_id, "part_id": part_id, "approval_status": approval_status, "required_qty": int(required_qty)}


def create_work_order(
    conn: Any,
    org_id: str,
    asset_id: str,
    title: str,
    wo_type: str = "corrective",
    priority: str = "medium",
    assigned_to: str | None = None,
    failure_code: str | None = None,
    required_part_id: str | None = None,
    required_qty: int = 0,
) -> dict[str, Any]:
    ensure_maintenance_tables(conn)
    asset = conn.execute("SELECT id, criticality, site FROM cmms_assets WHERE id = ?", (asset_id,)).fetchone()
    if not asset:
        raise ValueError(f"Asset '{asset_id}' not found")
    wid = f"wo-{uuid.uuid4().hex[:10]}"
    now = _now_iso()
    sla_due = compute_sla_deadline(priority, asset["criticality"], wo_type)
    conn.execute(
        """INSERT INTO cmms_work_orders
           (id, org_id, asset_id, title, wo_type, priority, status, assigned_to, failure_code,
            downtime_minutes, repair_minutes, required_part_id, required_qty, sla_due_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, 0, 0, ?, ?, ?, ?)""",
        (wid, org_id, asset_id, title.strip(), wo_type, priority, assigned_to, failure_code, required_part_id, int(required_qty), sla_due, now),
    )
    enqueue_event(conn, "work_order.created", "work_order", wid, {"asset_id": asset_id, "priority": priority}, idempotency_key=f"wo-created:{wid}")
    return {"id": wid, "asset_id": asset_id, "title": title.strip(), "wo_type": wo_type, "priority": priority, "status": "open", "sla_due_at": sla_due}


def trigger_work_order_procurement(conn: Any, work_order_id: str, created_by: str = "cmms_auto") -> dict[str, Any]:
    """Automated Maintenance -> Stock Check -> Shortage Detection -> RFQ Creation."""
    ensure_maintenance_tables(conn)
    wo = conn.execute("SELECT * FROM cmms_work_orders WHERE id = ?", (work_order_id,)).fetchone()
    if not wo:
        raise ValueError(f"Work order '{work_order_id}' not found")
    if not wo["required_part_id"] or int(wo["required_qty"] or 0) <= 0:
        return {"work_order_id": work_order_id, "shortage_qty": 0, "rfq_created": False, "reason": "No required part specified"}

    part = conn.execute("SELECT id, mpn, canonical_name, category FROM parts WHERE id = ?", (wo["required_part_id"],)).fetchone()
    avail_row = conn.execute(
        "SELECT COALESCE(SUM(quantity), 0) AS qty FROM inventory_listings WHERE part_id = ? AND status = 'active'",
        (wo["required_part_id"],),
    ).fetchone()
    available = int(avail_row["qty"] or 0)
    required = int(wo["required_qty"] or 0)
    shortage = max(0, required - available)

    if shortage == 0:
        return {
            "work_order_id": work_order_id,
            "part_id": wo["required_part_id"],
            "available_qty": available,
            "required_qty": required,
            "shortage_qty": 0,
            "rfq_created": False,
            "status": "stock_sufficient",
        }

    asset = conn.execute("SELECT site, name FROM cmms_assets WHERE id = ?", (wo["asset_id"],)).fetchone()
    rfq = create_rfq(
        conn,
        buyer_org_id=wo["org_id"],
        created_by=created_by,
        title=f"WO {wo['title']} — {part['mpn'] if part else wo['required_part_id']}",
        quantity=shortage,
        mpn=part["mpn"] if part else None,
        category=part["category"] if part else None,
        delivery_cluster=asset["site"] if asset else "MIDC Hingna",
        specs={"work_order_id": work_order_id, "asset_id": wo["asset_id"]},
        idempotency_key=f"wo-rfq:{work_order_id}:{wo['required_part_id']}",
    )
    conn.execute(
        "UPDATE cmms_work_orders SET status = 'awaiting_parts', linked_rfq_id = ? WHERE id = ?",
        (rfq["id"], work_order_id),
    )
    enqueue_event(
        conn,
        "maintenance.shortage_rfq_created",
        "work_order",
        work_order_id,
        {"rfq_id": rfq["id"], "shortage_qty": shortage, "part_id": wo["required_part_id"]},
        idempotency_key=f"maint-rfq:{work_order_id}:{rfq['id']}",
    )
    return {
        "work_order_id": work_order_id,
        "part_id": wo["required_part_id"],
        "available_qty": available,
        "required_qty": required,
        "shortage_qty": shortage,
        "rfq_created": True,
        "rfq_id": rfq["id"],
        "work_order_status": "awaiting_parts",
    }


def complete_work_order(conn: Any, work_order_id: str, downtime_minutes: int = 0, repair_minutes: int = 0) -> dict[str, Any]:
    ensure_maintenance_tables(conn)
    now = _now_iso()
    cur = conn.execute(
        "UPDATE cmms_work_orders SET status = 'completed', downtime_minutes = ?, repair_minutes = ?, completed_at = ? WHERE id = ?",
        (max(0, int(downtime_minutes)), max(0, int(repair_minutes)), now, work_order_id),
    )
    if not cur.rowcount:
        raise ValueError(f"Work order '{work_order_id}' not found")
    enqueue_event(conn, "work_order.completed", "work_order", work_order_id, {"downtime_minutes": downtime_minutes, "repair_minutes": repair_minutes}, idempotency_key=f"wo-done:{work_order_id}")
    return {"id": work_order_id, "status": "completed", "downtime_minutes": max(0, int(downtime_minutes)), "repair_minutes": max(0, int(repair_minutes)), "completed_at": now}


def compute_maintenance_analytics(conn: Any) -> dict[str, Any]:
    """Descriptive failure analytics with strict data-sufficiency checks for MTBF & MTTR."""
    ensure_maintenance_tables(conn)
    total_assets = int(conn.execute("SELECT COUNT(*) FROM cmms_assets").fetchone()[0])
    wos = [dict(r) for r in conn.execute("SELECT * FROM cmms_work_orders").fetchall()]

    failure_codes: dict[str, int] = {}
    downtime_by_asset: dict[str, int] = {}
    failures = []
    repairs = []
    for w in wos:
        if w.get("failure_code"):
            fc = w["failure_code"]
            failure_codes[fc] = failure_codes.get(fc, 0) + 1
        if int(w.get("downtime_minutes") or 0) > 0:
            downtime_by_asset[w["asset_id"]] = downtime_by_asset.get(w["asset_id"], 0) + int(w["downtime_minutes"])
        if w.get("wo_type") in ("corrective", "emergency"):
            failures.append(w)
        if w.get("status") == "completed" and int(w.get("repair_minutes") or 0) > 0:
            repairs.append(int(w["repair_minutes"]))

    mttr_mins = round(sum(repairs) / len(repairs), 1) if len(repairs) >= 2 else None
    mtbf_hours = None
    if len(failures) >= 2:
        timestamps = sorted(datetime.fromisoformat(f["created_at"].replace("Z", "+00:00")) for f in failures if f.get("created_at"))
        gaps_h = [(timestamps[i] - timestamps[i - 1]).total_seconds() / 3600.0 for i in range(1, len(timestamps))]
        if gaps_h:
            mtbf_hours = round(sum(gaps_h) / len(gaps_h), 2)

    return {
        "total_assets": total_assets,
        "total_work_orders": len(wos),
        "open_work_orders": sum(1 for w in wos if w["status"] not in ("completed", "cancelled")),
        "awaiting_parts": sum(1 for w in wos if w["status"] == "awaiting_parts"),
        "failure_codes": failure_codes,
        "downtime_minutes_by_asset": downtime_by_asset,
        "mttr_minutes": mttr_mins,
        "mtbf_hours": mtbf_hours,
        "reliability_note": (
            "Computed from persisted failures/repairs."
            if (mttr_mins is not None or mtbf_hours is not None)
            else "Insufficient failure/repair history (need >= 2 events) for MTBF/MTTR."
        ),
    }
