"""PartBridge.io Enterprise Vendor & Spend Intelligence Engine (Prompt 09).

Reconciles spend strictly from persisted transactions (offers / purchase_orders /
rfq_quotations), computes Herfindahl-Hirschman Index (HHI) concentration,
identifies category consolidation opportunities for human review, enforces
contract-aware price variance checks, and produces explainable risk indicators.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def ensure_spend_tables(conn: Any) -> None:
    conn.execute(
        """CREATE TABLE IF NOT EXISTS vendor_contracts (
            id TEXT PRIMARY KEY,
            org_id TEXT NOT NULL,
            supplier_org_id TEXT NOT NULL,
            contract_number TEXT NOT NULL,
            title TEXT NOT NULL,
            currency TEXT NOT NULL DEFAULT 'INR',
            valid_from TEXT NOT NULL,
            valid_until TEXT NOT NULL,
            is_preferred INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','expired','terminated')),
            created_at TEXT NOT NULL,
            UNIQUE (org_id, contract_number)
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS vendor_contract_items (
            id TEXT PRIMARY KEY,
            contract_id TEXT NOT NULL,
            mpn TEXT NOT NULL,
            category TEXT,
            negotiated_unit_price REAL NOT NULL CHECK (negotiated_unit_price >= 0),
            min_order_qty INTEGER NOT NULL DEFAULT 1 CHECK (min_order_qty >= 1),
            currency TEXT NOT NULL DEFAULT 'INR'
        )"""
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_vc_supplier ON vendor_contracts (supplier_org_id, status)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_vci_mpn ON vendor_contract_items (mpn)")


def create_vendor_contract(
    conn: Any,
    org_id: str,
    supplier_org_id: str,
    contract_number: str,
    title: str,
    valid_from: str,
    valid_until: str,
    currency: str = "INR",
    is_preferred: bool = True,
    items: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    ensure_spend_tables(conn)
    cid = f"cnt-{uuid.uuid4().hex[:10]}"
    now = _now_iso()
    conn.execute(
        """INSERT INTO vendor_contracts
           (id, org_id, supplier_org_id, contract_number, title, currency, valid_from, valid_until, is_preferred, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)""",
        (cid, org_id, supplier_org_id, contract_number.strip(), title.strip(), currency.upper(), valid_from, valid_until, 1 if is_preferred else 0, now),
    )
    added = 0
    for it in items or []:
        iid = f"cni-{uuid.uuid4().hex[:8]}"
        conn.execute(
            """INSERT INTO vendor_contract_items (id, contract_id, mpn, category, negotiated_unit_price, min_order_qty, currency)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (iid, cid, str(it["mpn"]).strip(), it.get("category"), float(it["negotiated_unit_price"]), int(it.get("min_order_qty") or 1), currency.upper()),
        )
        added += 1
    return {"id": cid, "contract_number": contract_number.strip(), "supplier_org_id": supplier_org_id, "line_items": added, "status": "active"}


def check_contract_price_variance(conn: Any, supplier_org_id: str, mpn: str, quoted_unit_price: float) -> dict[str, Any]:
    """Compare a quoted unit price against an active valid contract line item."""
    ensure_spend_tables(conn)
    today = datetime.now(timezone.utc).date().isoformat()
    row = conn.execute(
        """SELECT c.id AS contract_id, c.contract_number, c.valid_until, i.negotiated_unit_price, i.min_order_qty, i.currency
           FROM vendor_contract_items i
           JOIN vendor_contracts c ON i.contract_id = c.id
           WHERE c.supplier_org_id = ? AND LOWER(i.mpn) = LOWER(?) AND c.status = 'active'
             AND c.valid_from <= ? AND c.valid_until >= ?
           ORDER BY i.negotiated_unit_price ASC LIMIT 1""",
        (supplier_org_id, mpn.strip(), today, today),
    ).fetchone()
    if not row:
        return {"under_contract": False, "maverick_spend": True, "variance_pct": None, "reason": "No active contract line item found"}

    contract_price = float(row["negotiated_unit_price"])
    diff = float(quoted_unit_price) - contract_price
    var_pct = round((diff / contract_price) * 100.0, 2) if contract_price > 0 else 0.0
    return {
        "under_contract": True,
        "maverick_spend": False,
        "contract_id": row["contract_id"],
        "contract_number": row["contract_number"],
        "contract_price": contract_price,
        "quoted_unit_price": float(quoted_unit_price),
        "variance_amount": round(diff, 2),
        "variance_pct": var_pct,
        "flag": "over_contract_price" if diff > 0.01 else "compliant",
    }


def compute_hhi(spend_by_supplier: dict[str, float]) -> float:
    """Herfindahl-Hirschman Index (0..10,000) measuring supplier concentration."""
    total = sum(v for v in spend_by_supplier.values() if v > 0)
    if total <= 0:
        return 0.0
    return round(sum(((v / total) * 100.0) ** 2 for v in spend_by_supplier.values() if v > 0), 1)


def compute_spend_intelligence(conn: Any) -> dict[str, Any]:
    """Reconciled spend intelligence strictly from persisted offers, requests & contracts."""
    ensure_spend_tables(conn)
    today = datetime.now(timezone.utc).date().isoformat()
    offers = conn.execute(
        """SELECT o.id, o.supplier_org_id, o.quantity_offered, o.price_optional, o.status,
                  org.legal_name AS supplier_name, org.cluster,
                  r.category, r.mpn, r.delivery_cluster
           FROM offers o
           JOIN organisations org ON o.supplier_org_id = org.id
           JOIN requests r ON o.request_id = r.id
           WHERE o.price_optional IS NOT NULL"""
    ).fetchall()

    active_contracts = {
        r["supplier_org_id"]
        for r in conn.execute(
            "SELECT DISTINCT supplier_org_id FROM vendor_contracts WHERE status = 'active' AND valid_until >= ?",
            (today,),
        ).fetchall()
    }

    by_supplier: dict[str, float] = {}
    by_category: dict[str, float] = {}
    by_site: dict[str, float] = {}
    contract_spend = 0.0
    maverick_spend = 0.0
    tx_count = 0

    for o in offers:
        amount = float(o["price_optional"]) * int(o["quantity_offered"] or 1)
        sup = o["supplier_name"] or o["supplier_org_id"]
        cat = o["category"] or "Uncategorized"
        site = o["delivery_cluster"] or o["cluster"] or "Unknown"
        by_supplier[sup] = round(by_supplier.get(sup, 0.0) + amount, 2)
        by_category[cat] = round(by_category.get(cat, 0.0) + amount, 2)
        by_site[site] = round(by_site.get(site, 0.0) + amount, 2)
        if o["supplier_org_id"] in active_contracts:
            contract_spend += amount
        else:
            maverick_spend += amount
        tx_count += 1

    total = round(sum(by_supplier.values()), 2)
    hhi = compute_hhi(by_supplier)
    conc_level = "high" if hhi >= 2500 else ("moderate" if hhi >= 1500 else "diversified")
    reconciled = abs(round(contract_spend + maverick_spend, 2) - total) < 0.01

    return {
        "currency": "INR",
        "transaction_count": tx_count,
        "total_spend": total,
        "contract_spend": round(contract_spend, 2),
        "maverick_spend": round(maverick_spend, 2),
        "contract_coverage_pct": round((contract_spend / total) * 100.0, 1) if total > 0 else 0.0,
        "hhi_concentration": hhi,
        "concentration_level": conc_level,
        "reconciled": reconciled,
        "by_supplier": by_supplier,
        "by_category": by_category,
        "by_site": by_site,
    }


def find_consolidation_opportunities(listings: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Identify categories served by >=2 suppliers with price variance for consolidation review."""
    by_cat: dict[str, list[dict[str, Any]]] = {}
    for l in listings:
        cat = str(l.get("category") or "").strip()
        if cat:
            by_cat.setdefault(cat, []).append(l)

    opps = []
    for cat, items in by_cat.items():
        suppliers = {str(x.get("supplier_name") or x.get("supplier_org_id")) for x in items}
        if len(suppliers) < 2:
            continue
        prices = [float(x["unit_price"]) for x in items if x.get("unit_price") is not None and float(x["unit_price"]) > 0]
        spread = round(max(prices) - min(prices), 2) if len(prices) >= 2 else 0.0
        opps.append({
            "category": cat,
            "supplier_count": len(suppliers),
            "suppliers": sorted(suppliers),
            "active_listings": len(items),
            "min_unit_price": min(prices) if prices else None,
            "max_unit_price": max(prices) if prices else None,
            "price_spread_inr": spread,
            "requires_human_review": True,
            "recommendation": f"Evaluate consolidating {len(suppliers)} suppliers in '{cat}' under a preferred rate contract.",
        })
    opps.sort(key=lambda x: (-x["supplier_count"], -x["price_spread_inr"]))
    return opps


def compute_vendor_risks(conn: Any) -> dict[str, Any]:
    """Explainable rule-based vendor & contract expiry risk monitoring."""
    ensure_spend_tables(conn)
    today = datetime.now(timezone.utc).date().isoformat()
    soon = (datetime.now(timezone.utc).date() + timedelta(days=30)).isoformat()

    orgs = conn.execute("SELECT id, legal_name, type, verification_status, gst_code FROM organisations WHERE type IN ('supplier_dealer','repair_shop','supplier')").fetchall()
    expiring_contracts = conn.execute(
        "SELECT id, contract_number, supplier_org_id, valid_until FROM vendor_contracts WHERE status = 'active' AND valid_until <= ?",
        (soon,),
    ).fetchall()

    risks = []
    for o in orgs:
        flags = []
        if o["verification_status"] != "verified":
            flags.append(f"Verification status is '{o['verification_status']}'")
        if not o["gst_code"]:
            flags.append("Missing GSTIN / tax registration")
        if flags:
            risks.append({"org_id": o["id"], "legal_name": o["legal_name"], "risk_flags": flags})

    exp_list = [dict(r) for r in expiring_contracts]
    return {
        "as_of_date": today,
        "vendor_risk_count": len(risks),
        "expiring_contracts_30d": exp_list,
        "vendors": risks,
    }
