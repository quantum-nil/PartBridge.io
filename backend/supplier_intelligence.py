"""PartBridge.io Supplier Intelligence, Qualification & Historical RFQ Recommendation Engine.

Independently implemented using publicly documented procurement intelligence patterns:
- Bayesian-smoothed supplier reliability scoring (separates performance from sample confidence)
- Explicit 4-state supplier classification:
    verified | unverified_candidate | suspended | ineligible
- Supplier identity resolution & auditable duplicate detection (never auto-merges)
- Qualification & certification workflow with expiry tracking and human review
- Historical RFQ similarity recommendation (hard eligibility filters BEFORE weighted ranking)
- Recommendation acceptance/rejection feedback store for periodic evaluation & retraining
"""

from __future__ import annotations

import json
import math
import re
import uuid
from datetime import datetime, timezone
from typing import Any

from matching import haversine_km

MODEL_VERSION = "supplier-intel-bayesian-v1.0"
SUPPLIER_ORG_TYPES = ("supplier_dealer", "repair_shop", "supplier")

DEFAULT_WEIGHTS: dict[str, float] = {
    "quality": 0.22,
    "delivery": 0.20,
    "price": 0.16,
    "responsiveness": 0.18,
    "compliance": 0.12,
    "historical_fit": 0.12,
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_legal_name(name: str) -> str:
    s = (name or "").lower().strip()
    s = re.sub(r"\b(pvt|private|ltd|limited|llp|inc|corp|corporation|co|company|india)\b\.?", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def ensure_supplier_intel_tables(conn: Any) -> None:
    """Idempotently create qualification, certification, and feedback tables."""
    conn.execute(
        """CREATE TABLE IF NOT EXISTS supplier_certifications (
            id TEXT PRIMARY KEY,
            org_id TEXT NOT NULL,
            cert_type TEXT NOT NULL,
            cert_number TEXT,
            issuer TEXT,
            expires_at TEXT,
            verification_status TEXT NOT NULL DEFAULT 'pending',
            reviewed_by TEXT,
            created_at TEXT NOT NULL
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS supplier_verifications (
            id TEXT PRIMARY KEY,
            org_id TEXT NOT NULL,
            check_type TEXT NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('verified','pending','rejected','suspended')),
            evidence_note TEXT NOT NULL DEFAULT '',
            reviewed_by TEXT,
            reviewed_at TEXT NOT NULL
        )"""
    )
    conn.execute(
        """CREATE TABLE IF NOT EXISTS supplier_recommendation_feedback (
            id TEXT PRIMARY KEY,
            request_id TEXT NOT NULL,
            supplier_org_id TEXT NOT NULL,
            decision TEXT NOT NULL CHECK (decision IN ('accepted','rejected','shortlisted')),
            reason TEXT NOT NULL DEFAULT '',
            model_version TEXT NOT NULL,
            created_at TEXT NOT NULL
        )"""
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_sup_certs_org ON supplier_certifications (org_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_sup_ver_org ON supplier_verifications (org_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_sup_fb_req ON supplier_recommendation_feedback (request_id)")


def bayesian_smooth(observed_rate: float, sample_size: int, prior_mean: float = 0.72, prior_strength: float = 5.0) -> float:
    """Beta-Binomial posterior mean preventing tiny samples from dominating rankings."""
    n = max(0, int(sample_size))
    r = max(0.0, min(1.0, float(observed_rate)))
    return ((prior_strength * prior_mean) + (n * r)) / (prior_strength + n)


def sample_confidence(sample_size: int, half_saturation: float = 8.0) -> float:
    """Separate confidence metric (0..1) reflecting evidence volume."""
    n = max(0, int(sample_size))
    return round(n / (n + half_saturation), 3) if n > 0 else 0.05


def classify_supplier_status(org: dict[str, Any]) -> str:
    status = str(org.get("verification_status") or "pending").lower().strip()
    if status == "verified":
        return "verified"
    if status == "suspended":
        return "suspended"
    if status == "rejected":
        return "ineligible"
    return "unverified_candidate"


def compute_supplier_reliability(
    org: dict[str, Any],
    offers: list[dict[str, Any]],
    listings: list[dict[str, Any]],
    certifications: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Transparent Bayesian-smoothed supplier reliability & compliance scorecard."""
    certs = certifications or []
    total_offers = len(offers)
    accepted = sum(1 for o in offers if str(o.get("status") or "").lower() == "accepted")
    rejected_or_cancelled = sum(1 for o in offers if str(o.get("status") or "").lower() in ("rejected", "cancelled"))
    leads = [float(o["lead_time_hours"]) for o in offers if o.get("lead_time_hours") is not None]
    avg_lead_h = round(sum(leads) / len(leads), 1) if leads else None

    raw_resp_rel = float(org.get("response_reliability") or 0.75)
    median_resp_mins = float(org.get("median_response_mins") or 40.0)
    resp_speed_score = max(0.1, min(1.0, 1.0 - (median_resp_mins / 180.0)))
    responsiveness = round(bayesian_smooth(0.6 * raw_resp_rel + 0.4 * resp_speed_score, max(1, total_offers), prior_mean=0.72, prior_strength=4.0) * 100, 1)

    # Documentation completeness (GSTIN, email, phone, address)
    doc_fields = [org.get("gst_code"), org.get("contact_email"), org.get("contact_phone"), org.get("address")]
    doc_completeness = sum(1 for f in doc_fields if f and str(f).strip()) / len(doc_fields)

    # Certification validity check
    today_iso = datetime.now(timezone.utc).date().isoformat()
    valid_certs = 0
    expiring_soon = 0
    expired_certs = 0
    for c in certs:
        exp = str(c.get("expires_at") or "")[:10]
        if exp and exp < today_iso:
            expired_certs += 1
        else:
            valid_certs += 1
            if exp and exp <= (datetime.now(timezone.utc).date().isoformat()[:8] + "31"):
                expiring_soon += 1

    # Quality & delivery proxies (transparently labeled as smoothed baseline when transaction history is small)
    raw_win = (accepted / total_offers) if total_offers > 0 else 0.68
    cancel_rate = round((rejected_or_cancelled / total_offers) if total_offers > 0 else 0.0, 3)
    quality_score = round(bayesian_smooth(max(0.0, 0.92 - cancel_rate * 0.4), total_offers, prior_mean=0.76, prior_strength=5.0) * 100, 1)
    delivery_raw = max(0.3, min(1.0, 1.0 - ((avg_lead_h or 24.0) / 168.0)))
    delivery_score = round(bayesian_smooth(delivery_raw, len(leads), prior_mean=0.74, prior_strength=4.0) * 100, 1)
    price_comp = round(bayesian_smooth(raw_win, total_offers, prior_mean=0.70, prior_strength=5.0) * 100, 1)

    ver_cls = classify_supplier_status(org)
    ver_bonus = 1.0 if ver_cls == "verified" else (0.55 if ver_cls == "unverified_candidate" else 0.1)
    compliance_score = round(min(100.0, (0.55 * ver_bonus + 0.35 * doc_completeness + (0.10 if valid_certs > 0 or expired_certs == 0 else 0.0)) * 100), 1)

    active_listings = [l for l in listings if str(l.get("status") or "") == "active" and int(l.get("quantity") or 0) > 0]
    categories = sorted({str(l.get("category")) for l in listings if l.get("category")})

    perf_score = round(
        0.24 * quality_score + 0.22 * delivery_score + 0.14 * price_comp + 0.22 * responsiveness + 0.18 * compliance_score,
        1,
    )
    confidence = sample_confidence(total_offers + len(active_listings))

    risk_flags: list[str] = []
    if ver_cls != "verified":
        risk_flags.append(f"Verification status: {ver_cls}")
    if expired_certs > 0:
        risk_flags.append(f"{expired_certs} expired certification(s)")
    if not org.get("gst_code"):
        risk_flags.append("Missing GSTIN / tax identifier")
    if total_offers == 0:
        risk_flags.append("Low transaction history (Bayesian prior applied)")

    return {
        "org_id": org["id"],
        "legal_name": org["legal_name"],
        "type": org.get("type"),
        "cluster": org.get("cluster"),
        "gst_code": org.get("gst_code"),
        "verification_status": org.get("verification_status"),
        "eligibility_class": ver_cls,
        "performance_score": perf_score,
        "reliability_confidence": confidence,
        "components": {
            "quality": quality_score,
            "delivery": delivery_score,
            "price_competitiveness": price_comp,
            "responsiveness": responsiveness,
            "compliance": compliance_score,
        },
        "metrics": {
            "total_offers": total_offers,
            "accepted_offers": accepted,
            "cancellation_rate": cancel_rate,
            "avg_lead_time_hours": avg_lead_h,
            "median_response_mins": org.get("median_response_mins"),
            "active_in_stock_listings": len(active_listings),
            "documentation_completeness": round(doc_completeness, 2),
            "valid_certifications": valid_certs,
            "expired_certifications": expired_certs,
            "expiring_soon": expiring_soon,
        },
        "categories": categories,
        "risk_flags": risk_flags,
        "model_version": MODEL_VERSION,
    }


def detect_duplicate_suppliers(orgs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Auditable duplicate supplier detection by GSTIN or normalized legal name (never auto-merges)."""
    clusters: list[dict[str, Any]] = []
    visited: set[str] = set()
    for i, a in enumerate(orgs):
        aid = str(a["id"])
        if aid in visited:
            continue
        a_gst = re.sub(r"[^A-Z0-9]", "", str(a.get("gst_code") or "").upper())
        a_name = normalize_legal_name(a.get("legal_name") or "")
        group = [a]
        reasons: list[str] = []
        for b in orgs[i + 1 :]:
            bid = str(b["id"])
            if bid in visited:
                continue
            b_gst = re.sub(r"[^A-Z0-9]", "", str(b.get("gst_code") or "").upper())
            b_name = normalize_legal_name(b.get("legal_name") or "")
            if a_gst and b_gst and a_gst == b_gst:
                group.append(b)
                visited.add(bid)
                reasons.append(f"Matching GSTIN ({a_gst})")
            elif a_name and b_name and a_name == b_name:
                group.append(b)
                visited.add(bid)
                reasons.append("Matching normalized legal name")
        if len(group) > 1:
            visited.add(aid)
            clusters.append({
                "primary_candidate_id": aid,
                "size": len(group),
                "reasons": list(dict.fromkeys(reasons)),
                "auto_merged": False,
                "members": [{"id": m["id"], "legal_name": m["legal_name"], "gst_code": m.get("gst_code"), "cluster": m.get("cluster")} for m in group],
            })
    return clusters


def recommend_suppliers_for_rfq(
    target_req: dict[str, Any],
    suppliers: list[dict[str, Any]],
    scorecards: dict[str, dict[str, Any]],
    historical_requests: list[dict[str, Any]],
    historical_offers: list[dict[str, Any]],
    listings: list[dict[str, Any]],
    weights: dict[str, float] | None = None,
    require_verified: bool = False,
) -> dict[str, Any]:
    """Historical RFQ Supplier Prediction with hard eligibility filters BEFORE weighted ranking."""
    w = weights or DEFAULT_WEIGHTS
    target_cat = str(target_req.get("category") or "").lower().strip()
    target_mpn = str(target_req.get("mpn") or "").lower().replace("-", "").strip()
    target_lat = target_req.get("lat")
    target_lon = target_req.get("lon")
    target_id = str(target_req.get("id") or "")

    # 1. Retrieve similar historical sourcing events
    similar_req_scores: dict[str, float] = {}
    for hr in historical_requests:
        hid = str(hr.get("id") or "")
        if hid == target_id:
            continue
        sim = 0.0
        h_mpn = str(hr.get("mpn") or "").lower().replace("-", "").strip()
        h_cat = str(hr.get("category") or "").lower().strip()
        if target_mpn and h_mpn and (target_mpn == h_mpn or target_mpn[:4] == h_mpn[:4]):
            sim += 0.65 if target_mpn == h_mpn else 0.35
        if target_cat and h_cat and target_cat == h_cat:
            sim += 0.35
        if sim > 0:
            similar_req_scores[hid] = min(1.0, sim)

    # Historical outcome affinity per supplier (never treats selection alone as guaranteed quality)
    hist_fit: dict[str, list[str]] = {}
    hist_score: dict[str, float] = {}
    for ho in historical_offers:
        rid = str(ho.get("request_id") or "")
        if rid not in similar_req_scores:
            continue
        sid = str(ho.get("supplier_org_id") or "")
        sim = similar_req_scores[rid]
        outcome_mult = 1.0 if str(ho.get("status") or "").lower() == "accepted" else 0.6
        hist_score[sid] = min(100.0, hist_score.get(sid, 0.0) + sim * outcome_mult * 60.0)
        hist_fit.setdefault(sid, []).append(f"Participated in similar RFQ {rid} ({ho.get('status')})")

    # Catalog match per supplier
    stock_match: dict[str, list[str]] = {}
    for l in listings:
        sid = str(l.get("supplier_org_id") or "")
        l_mpn = str(l.get("mpn") or "").lower().replace("-", "").strip()
        l_cat = str(l.get("category") or "").lower().strip()
        qty = int(l.get("quantity") or 0)
        if qty <= 0:
            continue
        if target_mpn and l_mpn == target_mpn:
            stock_match.setdefault(sid, []).append(f"In-stock exact MPN {l.get('mpn')} ({qty} units)")
        elif target_cat and l_cat == target_cat:
            stock_match.setdefault(sid, []).append(f"Active stock in {l.get('category')} ({qty} units)")

    eligible: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []

    for sup in suppliers:
        sid = str(sup["id"])
        sc = scorecards.get(sid, {})
        cls = classify_supplier_status(sup)
        if cls in ("suspended", "ineligible"):
            excluded.append({"org_id": sid, "legal_name": sup["legal_name"], "eligibility_class": cls, "reason": f"Excluded: status is {cls}"})
            continue
        if require_verified and cls != "verified":
            excluded.append({"org_id": sid, "legal_name": sup["legal_name"], "eligibility_class": cls, "reason": "Excluded: requires verified supplier"})
            continue

        comps = sc.get("components", {})
        h_val = round(min(100.0, hist_score.get(sid, 0.0) + (35.0 if stock_match.get(sid) else 0.0)), 1)
        total = round(
            w["quality"] * comps.get("quality", 60.0)
            + w["delivery"] * comps.get("delivery", 60.0)
            + w["price"] * comps.get("price_competitiveness", 60.0)
            + w["responsiveness"] * comps.get("responsiveness", 60.0)
            + w["compliance"] * comps.get("compliance", 50.0)
            + w["historical_fit"] * h_val,
            1,
        )

        dist_km = None
        if target_lat is not None and target_lon is not None and sup.get("lat") is not None and sup.get("lon") is not None:
            dist_km = haversine_km(float(target_lat), float(target_lon), float(sup["lat"]), float(sup["lon"]))

        evidence = list(stock_match.get(sid, [])[:2]) + list(hist_fit.get(sid, [])[:2])
        if not evidence:
            evidence.append("General network supplier — no prior RFQ overlap for this category/MPN")

        eligible.append({
            "org_id": sid,
            "legal_name": sup["legal_name"],
            "cluster": sup.get("cluster"),
            "distance_km": dist_km,
            "eligibility_class": cls,
            "recommendation_score": total,
            "reliability_confidence": sc.get("reliability_confidence", 0.05),
            "performance_score": sc.get("performance_score", 0.0),
            "historical_fit_score": h_val,
            "evidence": evidence,
            "risk_flags": sc.get("risk_flags", []),
        })

    eligible.sort(key=lambda x: (-x["recommendation_score"], x["distance_km"] if x["distance_km"] is not None else 9999))
    return {
        "request_id": target_id,
        "model_version": MODEL_VERSION,
        "similar_historical_rfqs": len(similar_req_scores),
        "weights": w,
        "eligible_count": len(eligible),
        "excluded_count": len(excluded),
        "recommendations": eligible,
        "excluded": excluded,
    }
