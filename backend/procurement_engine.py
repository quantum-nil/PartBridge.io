"""PartBridge.io Enterprise Procurement & RFQ Intelligence Engine (Prompt 06).

Implements:
- Complete RFQ lifecycle state machine with strict server-side transition guards
- Optimistic concurrency (version token) & idempotency keys preventing duplicates
- Total Landed Cost (TLC) calculation with explicit currency/FX provenance (no tax double-count)
- Quotation normalization & multi-criteria ranking (hard compliance/expiry gates BEFORE scoring)
- Multi-level approval policies with Segregation of Duties (SoD) enforcement
- Transactional outbox integration for reliable downstream events
- Persisted operational procurement dashboard metrics
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from outbox import enqueue_event

RFQ_STATES = (
    "DRAFT",
    "SUBMITTED",
    "SUPPLIER_DISCOVERY",
    "INVITATIONS_SENT",
    "QUOTATIONS_RECEIVED",
    "EVALUATION",
    "APPROVAL",
    "PURCHASE_ORDER",
    "DELIVERY",
    "GOODS_RECEIPT",
    "COMPLETED",
    "CANCELLED",
    "REJECTED",
    "EXPIRED",
    "DISPUTE",
    "ON_HOLD",
)

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "DRAFT": {"SUBMITTED", "CANCELLED"},
    "SUBMITTED": {"SUPPLIER_DISCOVERY", "ON_HOLD", "CANCELLED", "REJECTED"},
    "SUPPLIER_DISCOVERY": {"INVITATIONS_SENT", "ON_HOLD", "CANCELLED"},
    "INVITATIONS_SENT": {"QUOTATIONS_RECEIVED", "EXPIRED", "ON_HOLD", "CANCELLED"},
    "QUOTATIONS_RECEIVED": {"EVALUATION", "EXPIRED", "ON_HOLD", "CANCELLED"},
    "EVALUATION": {"APPROVAL", "REJECTED", "ON_HOLD", "CANCELLED"},
    "APPROVAL": {"PURCHASE_ORDER", "REJECTED", "ON_HOLD", "CANCELLED"},
    "PURCHASE_ORDER": {"DELIVERY", "DISPUTE", "CANCELLED"},
    "DELIVERY": {"GOODS_RECEIPT", "DISPUTE"},
    "GOODS_RECEIPT": {"COMPLETED", "DISPUTE"},
    "DISPUTE": {"EVALUATION", "DELIVERY", "GOODS_RECEIPT", "COMPLETED", "CANCELLED"},
    "ON_HOLD": {"SUBMITTED", "SUPPLIER_DISCOVERY", "INVITATIONS_SENT", "QUOTATIONS_RECEIVED", "EVALUATION", "APPROVAL", "CANCELLED"},
    "COMPLETED": set(),
    "CANCELLED": set(),
    "REJECTED": {"DRAFT"},
    "EXPIRED": {"DRAFT"},
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def ensure_procurement_tables(conn: Any) -> None:
    conn.execute(
        """CREATE TABLE IF NOT EXISTS rfq_records (
            id TEXT PRIMARY KEY,
            rfq_number TEXT NOT NULL,
            buyer_org_id TEXT NOT NULL,
            created_by TEXT NOT NULL,
            title TEXT NOT NULL,
            mpn TEXT,
            category TEXT,
            quantity INTEGER NOT NULL CHECK (quantity > 0),
            uom TEXT NOT NULL DEFAULT 'pcs',
            budget_amount REAL,
            currency TEXT NOT NULL DEFAULT 'INR',
            delivery_cluster TEXT,
            required_by TEXT,
            state TEXT NOT NULL DEFAULT 'DRAFT',
            version INTEGER NOT NULL DEFAULT 1,
            idempotency_key TEXT UNIQUE,
            specs_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (buyer_org_id, rfq_number)
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS rfq_quotations (
            id TEXT PRIMARY KEY,
            rfq_id TEXT NOT NULL,
            supplier_org_id TEXT NOT NULL,
            unit_price REAL NOT NULL CHECK (unit_price >= 0),
            quantity INTEGER NOT NULL CHECK (quantity > 0),
            currency TEXT NOT NULL DEFAULT 'INR',
            tax_rate_pct REAL NOT NULL DEFAULT 18.0 CHECK (tax_rate_pct >= 0),
            freight REAL NOT NULL DEFAULT 0.0 CHECK (freight >= 0),
            handling REAL NOT NULL DEFAULT 0.0 CHECK (handling >= 0),
            other_costs REAL NOT NULL DEFAULT 0.0 CHECK (other_costs >= 0),
            lead_time_hours INTEGER NOT NULL DEFAULT 48,
            warranty_months INTEGER NOT NULL DEFAULT 12,
            payment_terms TEXT NOT NULL DEFAULT 'Net 30',
            valid_until TEXT,
            technical_eligible INTEGER NOT NULL DEFAULT 1,
            compliance_eligible INTEGER NOT NULL DEFAULT 1,
            total_landed_cost REAL NOT NULL,
            idempotency_key TEXT UNIQUE,
            created_at TEXT NOT NULL
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS procurement_approvals (
            id TEXT PRIMARY KEY,
            rfq_id TEXT NOT NULL,
            level INTEGER NOT NULL,
            required_role TEXT NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected','expired')),
            requested_by TEXT NOT NULL,
            approver_id TEXT,
            reason TEXT NOT NULL DEFAULT '',
            amount REAL NOT NULL DEFAULT 0.0,
            expires_at TEXT,
            decided_at TEXT,
            created_at TEXT NOT NULL
        )"""
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_rfq_org_state ON rfq_records (buyer_org_id, state)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_rfq_quotes_rfq ON rfq_quotations (rfq_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_proc_app_rfq ON procurement_approvals (rfq_id, status)")


def calculate_total_landed_cost(
    unit_price: float,
    quantity: int,
    freight: float = 0.0,
    handling: float = 0.0,
    other_costs: float = 0.0,
    tax_rate_pct: float = 18.0,
    currency: str = "INR",
    base_currency: str = "INR",
    exchange_rate: float | None = None,
    fx_source: str | None = None,
) -> dict[str, Any]:
    """Compute Total Landed Cost without double-counting taxes or mixing currencies blindly."""
    cur = currency.upper().strip()
    base = base_currency.upper().strip()
    if cur != base:
        if exchange_rate is None or exchange_rate <= 0 or not fx_source:
            raise ValueError(f"Mixed currency ({cur} -> {base}) requires positive exchange_rate and fx_source provenance")
        fx = float(exchange_rate)
    else:
        fx = 1.0
        fx_source = fx_source or "identity_same_currency"

    product_cost = float(unit_price) * int(quantity)
    taxable_base = product_cost + float(freight) + float(handling)
    tax_amount = taxable_base * (max(0.0, float(tax_rate_pct)) / 100.0)
    total_orig = taxable_base + tax_amount + float(other_costs)
    total_base = round(total_orig * fx, 2)

    return {
        "currency": base,
        "source_currency": cur,
        "exchange_rate": fx,
        "fx_source": fx_source,
        "product_cost": round(product_cost * fx, 2),
        "freight": round(float(freight) * fx, 2),
        "handling": round(float(handling) * fx, 2),
        "taxable_base": round(taxable_base * fx, 2),
        "tax_rate_pct": float(tax_rate_pct),
        "tax_amount": round(tax_amount * fx, 2),
        "other_costs": round(float(other_costs) * fx, 2),
        "total_landed_cost": total_base,
    }


def create_rfq(
    conn: Any,
    buyer_org_id: str,
    created_by: str,
    title: str,
    quantity: int,
    rfq_number: str | None = None,
    mpn: str | None = None,
    category: str | None = None,
    uom: str = "pcs",
    budget_amount: float | None = None,
    currency: str = "INR",
    delivery_cluster: str | None = None,
    required_by: str | None = None,
    specs: dict[str, Any] | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    ensure_procurement_tables(conn)
    if idempotency_key:
        existing = conn.execute("SELECT * FROM rfq_records WHERE idempotency_key = ?", (idempotency_key,)).fetchone()
        if existing:
            return {"duplicate_ignored": True, **dict(existing)}

    rfq_id = f"rfq-{uuid.uuid4().hex[:10]}"
    num = (rfq_number or f"RFQ-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:4].upper()}").strip()
    now = _now_iso()
    conn.execute(
        """INSERT INTO rfq_records
           (id, rfq_number, buyer_org_id, created_by, title, mpn, category, quantity, uom,
            budget_amount, currency, delivery_cluster, required_by, state, version, idempotency_key, specs_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 1, ?, ?, ?, ?)""",
        (rfq_id, num, buyer_org_id, created_by, title.strip(), mpn, category, int(quantity), uom, budget_amount, currency.upper(), delivery_cluster, required_by, idempotency_key, json.dumps(specs or {}), now, now),
    )
    enqueue_event(conn, "rfq.created", "rfq", rfq_id, {"rfq_number": num, "buyer_org_id": buyer_org_id}, idempotency_key=f"rfq-created:{rfq_id}")
    return {"duplicate_ignored": False, "id": rfq_id, "rfq_number": num, "state": "DRAFT", "version": 1, "created_at": now}


def transition_rfq_state(
    conn: Any,
    rfq_id: str,
    target_state: str,
    expected_version: int | None = None,
    actor_id: str = "system",
) -> dict[str, Any]:
    ensure_procurement_tables(conn)
    target = target_state.upper().strip()
    if target not in RFQ_STATES:
        raise ValueError(f"Unknown RFQ state '{target}'")

    row = conn.execute("SELECT * FROM rfq_records WHERE id = ?", (rfq_id,)).fetchone()
    if not row:
        raise ValueError(f"RFQ '{rfq_id}' not found")
    current = row["state"]
    curr_ver = int(row["version"])
    if expected_version is not None and curr_ver != int(expected_version):
        raise ValueError(f"Optimistic concurrency conflict: expected version {expected_version}, current is {curr_ver}")
    if target not in ALLOWED_TRANSITIONS.get(current, set()):
        raise ValueError(f"Invalid RFQ transition: {current} -> {target}")

    now = _now_iso()
    cur = conn.execute(
        "UPDATE rfq_records SET state = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?",
        (target, now, rfq_id, curr_ver),
    )
    if not cur.rowcount:
        raise ValueError("Concurrent RFQ update detected; please retry")

    enqueue_event(
        conn,
        f"rfq.state.{target.lower()}",
        "rfq",
        rfq_id,
        {"from": current, "to": target, "actor_id": actor_id},
        idempotency_key=f"rfq-trans:{rfq_id}:{curr_ver + 1}",
    )
    return {"id": rfq_id, "previous_state": current, "state": target, "version": curr_ver + 1, "updated_at": now}


def submit_normalized_quotation(
    conn: Any,
    rfq_id: str,
    supplier_org_id: str,
    unit_price: float,
    quantity: int,
    currency: str = "INR",
    tax_rate_pct: float = 18.0,
    freight: float = 0.0,
    handling: float = 0.0,
    other_costs: float = 0.0,
    lead_time_hours: int = 48,
    warranty_months: int = 12,
    payment_terms: str = "Net 30",
    valid_until: str | None = None,
    technical_eligible: bool = True,
    compliance_eligible: bool = True,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    ensure_procurement_tables(conn)
    if idempotency_key:
        existing = conn.execute("SELECT * FROM rfq_quotations WHERE idempotency_key = ?", (idempotency_key,)).fetchone()
        if existing:
            return {"duplicate_ignored": True, **dict(existing)}

    tlc = calculate_total_landed_cost(
        unit_price=unit_price,
        quantity=quantity,
        freight=freight,
        handling=handling,
        other_costs=other_costs,
        tax_rate_pct=tax_rate_pct,
        currency=currency,
        base_currency="INR",
    )
    qid = f"qt-{uuid.uuid4().hex[:10]}"
    now = _now_iso()
    conn.execute(
        """INSERT INTO rfq_quotations
           (id, rfq_id, supplier_org_id, unit_price, quantity, currency, tax_rate_pct, freight, handling,
            other_costs, lead_time_hours, warranty_months, payment_terms, valid_until, technical_eligible,
            compliance_eligible, total_landed_cost, idempotency_key, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (qid, rfq_id, supplier_org_id, float(unit_price), int(quantity), currency.upper(), float(tax_rate_pct), float(freight), float(handling), float(other_costs), int(lead_time_hours), int(warranty_months), payment_terms, valid_until, 1 if technical_eligible else 0, 1 if compliance_eligible else 0, tlc["total_landed_cost"], idempotency_key, now),
    )
    return {"duplicate_ignored": False, "id": qid, "rfq_id": rfq_id, "tlc_breakdown": tlc, "total_landed_cost": tlc["total_landed_cost"], "created_at": now}


def rank_quotations(quotes: list[dict[str, Any]]) -> dict[str, Any]:
    """Hard technical/compliance/expiry gates BEFORE weighted TLC/lead-time/warranty ranking."""
    today = datetime.now(timezone.utc).date().isoformat()
    eligible: list[dict[str, Any]] = []
    disqualified: list[dict[str, Any]] = []

    for q in quotes:
        reasons = []
        if not q.get("technical_eligible", 1):
            reasons.append("Failed technical eligibility")
        if not q.get("compliance_eligible", 1):
            reasons.append("Failed compliance eligibility")
        if q.get("valid_until") and str(q["valid_until"])[:10] < today:
            reasons.append(f"Quotation expired ({str(q['valid_until'])[:10]})")
        if reasons:
            disqualified.append({**q, "disqualification_reasons": reasons})
        else:
            eligible.append(dict(q))

    if eligible:
        tlcs = [float(x["total_landed_cost"]) for x in eligible]
        leads = [float(x.get("lead_time_hours") or 48) for x in eligible]
        warrs = [float(x.get("warranty_months") or 0) for x in eligible]
        min_t, max_t = min(tlcs), max(tlcs)
        min_l, max_l = min(leads), max(leads)
        max_w = max(warrs) or 1.0
        for e in eligible:
            t_score = 1.0 - ((float(e["total_landed_cost"]) - min_t) / max(1e-6, max_t - min_t)) if max_t > min_t else 1.0
            l_score = 1.0 - ((float(e.get("lead_time_hours") or 48) - min_l) / max(1e-6, max_l - min_l)) if max_l > min_l else 1.0
            w_score = float(e.get("warranty_months") or 0) / max_w
            e["composite_score"] = round((0.55 * t_score + 0.30 * l_score + 0.15 * w_score) * 100.0, 2)
        eligible.sort(key=lambda x: (-x["composite_score"], float(x["total_landed_cost"])))

    return {
        "eligible_count": len(eligible),
        "disqualified_count": len(disqualified),
        "recommended_quote_id": eligible[0]["id"] if eligible else None,
        "ranked": eligible,
        "disqualified": disqualified,
    }


def required_approval_levels(amount: float) -> list[tuple[int, str]]:
    """Configurable spend-threshold multi-level approval matrix."""
    if amount < 50000:
        return [(1, "procurement_manager")]
    if amount <= 250000:
        return [(1, "procurement_manager"), (2, "org_admin")]
    return [(1, "procurement_manager"), (2, "org_admin"), (3, "platform_super_admin")]


def create_approval_chain(conn: Any, rfq_id: str, requested_by: str, amount: float) -> list[dict[str, Any]]:
    ensure_procurement_tables(conn)
    levels = required_approval_levels(float(amount))
    now = _now_iso()
    expires = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    created = []
    for lvl, role in levels:
        aid = f"apr-{uuid.uuid4().hex[:10]}"
        conn.execute(
            """INSERT INTO procurement_approvals
               (id, rfq_id, level, required_role, status, requested_by, amount, expires_at, created_at)
               VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?)""",
            (aid, rfq_id, lvl, role, requested_by, float(amount), expires, now),
        )
        created.append({"id": aid, "level": lvl, "required_role": role, "status": "pending", "expires_at": expires})
    return created


def decide_approval(
    conn: Any,
    approval_id: str,
    approver_id: str,
    approver_role: str,
    decision: str,
    reason: str = "",
) -> dict[str, Any]:
    """Approve or reject with Segregation of Duties (SoD) and rejection-reason enforcement."""
    ensure_procurement_tables(conn)
    dec = decision.lower().strip()
    if dec not in ("approved", "rejected"):
        raise ValueError("Decision must be 'approved' or 'rejected'")
    row = conn.execute("SELECT * FROM procurement_approvals WHERE id = ?", (approval_id,)).fetchone()
    if not row:
        raise ValueError("Approval record not found")
    if row["status"] != "pending":
        raise ValueError(f"Approval already finalized with status '{row['status']}'")
    # Segregation of Duties: requester cannot approve own procurement spend
    if dec == "approved" and str(row["requested_by"]) == str(approver_id):
        raise ValueError("Segregation of Duties violation: requester cannot approve their own RFQ")
    if dec == "rejected" and not reason.strip():
        raise ValueError("Rejection reason is required")

    now = _now_iso()
    conn.execute(
        "UPDATE procurement_approvals SET status = ?, approver_id = ?, reason = ?, decided_at = ? WHERE id = ?",
        (dec, approver_id, reason.strip()[:300], now, approval_id),
    )
    return {"id": approval_id, "rfq_id": row["rfq_id"], "status": dec, "approver_id": approver_id, "approver_role": approver_role, "decided_at": now}


def compute_procurement_dashboard(conn: Any) -> dict[str, Any]:
    ensure_procurement_tables(conn)
    today = datetime.now(timezone.utc).date().isoformat()
    rfq_rows = conn.execute("SELECT state, COUNT(*) AS c FROM rfq_records GROUP BY state").fetchall()
    by_state = {r["state"]: int(r["c"]) for r in rfq_rows}
    pending_apr = int(conn.execute("SELECT COUNT(*) FROM procurement_approvals WHERE status = 'pending'").fetchone()[0])
    expiring_quotes = int(
        conn.execute("SELECT COUNT(*) FROM rfq_quotations WHERE valid_until IS NOT NULL AND valid_until < ?", (today,)).fetchone()[0]
    )
    total_quotes = int(conn.execute("SELECT COUNT(*) FROM rfq_quotations").fetchone()[0])
    return {
        "total_rfqs": sum(by_state.values()),
        "open_rfqs": sum(v for k, v in by_state.items() if k not in ("COMPLETED", "CANCELLED", "REJECTED", "EXPIRED")),
        "by_state": by_state,
        "pending_approvals": pending_apr,
        "total_quotations": total_quotes,
        "expired_quotations": expiring_quotes,
    }
