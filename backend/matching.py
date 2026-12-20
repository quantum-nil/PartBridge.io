"""PartBridge 7-Stage Hybrid Explainable Matching Engine.

Stages:
1. Parse       - Deterministic structured extraction (+ optional LLM JSON extraction hook)
2. Normalize   - Unit conversion, alias dictionary, canonical MPN normalization
3. Hard Filter - Reject critical dimension/rating conflicts & zero-stock listings
4. Retrieve    - Exact, alias, fuzzy token & category retrieval
5. Rank        - Transparent weighted formula:
                 RankScore = 0.40 * attribute_match
                           + 0.20 * stock_confidence
                           + 0.15 * supplier_verification
                           + 0.15 * proximity_score
                           + 0.10 * response_reliability
6. Explain     - Exact matched fields, missing fields, conflicts, freshness warnings
7. Verify      - Never certifies safety-critical compatibility automatically
"""

from __future__ import annotations

import json
import math
import os
import re
from datetime import datetime, timezone
from typing import Any

# Common industrial alias dictionary for synonym & abbreviation expansion
ALIAS_MAP: dict[str, list[str]] = {
    "bearing": ["ball bearing", "deep groove", "roller bearing", "tapered roller", "pillow block", "journal bearing"],
    "seal": ["mechanical seal", "shaft seal", "oil seal", "lip seal", "cartridge seal", "pump seal"],
    "motor": ["induction motor", "3-phase motor", "ac motor", "electric motor", "squirrel cage"],
    "contactor": ["magnetic contactor", "power contactor", "ac contactor", "relay contactor"],
    "belt": ["v-belt", "vee belt", "drive belt", "fan belt", "transmission belt"],
    "valve": ["solenoid valve", "directional valve", "5/2 valve", "pneumatic valve", "hydraulic valve"],
    "pump": ["hydraulic pump", "gear pump", "centrifugal pump", "impeller"],
    "plc": ["programmable logic controller", "cpu module", "automation controller", "s7-1200"],
    "hose": ["hydraulic hose", "high pressure hose", "braided hose", "flex hose"],
    "impeller": ["pump impeller", "centrifugal impeller", "closed impeller", "rotor wheel"],
    "fan": ["cooling fan", "motor fan", "impeller fan", "cowl fan"],
}

KNOWN_MANUFACTURERS = [
    "SKF", "Timken", "NSK", "FAG", "NTN", "Grundfos", "Siemens", "ABB",
    "Gates", "Festo", "Bosch Rexroth", "Rexroth", "Parker", "Crompton Greaves",
    "Crompton", "Schneider", "Kirloskar", "KSB", "Allen-Bradley", "Delta",
]

CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "Bearings": ["bearing", "6205", "6308", "6204", "30207", "roller", "deep groove", "skf", "timken", "fag", "nsk"],
    "Seals & Gaskets": ["seal", "gasket", "o-ring", "mechanical seal", "oil seal", "lip seal"],
    "Motors & Drives": ["motor", "induction", "kw", "hp", "vfd", "fan", "crompton", "siemens motor"],
    "Electrical & Automation": ["contactor", "plc", "breaker", "relay", "s7-1200", "af16", "cpu", "module", "mcb"],
    "Belts & Transmission": ["v-belt", "belt", "b-52", "b52", "pulley", "coupling", "chain", "gates"],
    "Pneumatics & Valves": ["solenoid", "valve", "5/2", "festo", "cylinder", "pneumatic", "regulator"],
    "Hydraulics": ["hydraulic", "gear pump", "rexroth", "hose", "parker", "bar", "psi"],
    "Pumps & Impellers": ["impeller", "pump", "centrifugal", "kirloskar", "ksb", "grundfos"],
}

CRITICAL_KEYS = {"bore_mm", "outer_diameter_mm", "width_mm", "voltage_v", "power_kw", "shaft_mm", "pressure_bar"}


def normalize_mpn(text: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (text or "").upper())


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(r * c, 2)


def _to_mm(value: float, unit: str) -> float:
    u = unit.lower().strip()
    if u in ("cm",):
        return round(value * 10.0, 2)
    if u in ("in", "inch", "inches", '"'):
        return round(value * 25.4, 2)
    if u in ("m",):
        return round(value * 1000.0, 2)
    return round(value, 2)


def _to_kw(value: float, unit: str) -> float:
    u = unit.lower().strip()
    if u in ("hp", "bhp"):
        return round(value * 0.7457, 2)
    if u in ("w", "watt", "watts"):
        return round(value / 1000.0, 2)
    return round(value, 2)


def _to_bar(value: float, unit: str) -> float:
    u = unit.lower().strip()
    if u == "psi":
        return round(value * 0.0689476, 1)
    if u == "mpa":
        return round(value * 10.0, 1)
    return round(value, 1)


def parse_free_text_request(free_text: str, user_specs: dict[str, Any] | None = None) -> dict[str, Any]:
    """Extract structured fields with provenance, normalized units, and missing critical fields.
    Uses deterministic rules so the platform never breaks when an external LLM is unavailable.
    """
    text = (free_text or "").strip()
    lower = text.lower()
    user_specs = user_specs or {}

    fields: dict[str, dict[str, Any]] = {}

    def set_field(key: str, val: Any, source: str, confidence: float, unit: str = "") -> None:
        if val is None or val == "":
            return
        fields[key] = {
            "value": val,
            "unit": unit,
            "source": source,
            "confidence": round(confidence, 2),
        }

    # 1. Category inference
    inferred_category = ""
    best_hits = 0
    for cat, kws in CATEGORY_KEYWORDS.items():
        hits = sum(1 for kw in kws if kw in lower)
        if hits > best_hits:
            best_hits = hits
            inferred_category = cat
    if user_specs.get("category"):
        set_field("category", user_specs["category"], "user_provided", 1.0)
    elif inferred_category:
        set_field("category", inferred_category, "inferred", min(0.95, 0.65 + 0.1 * best_hits))

    # 2. Manufacturer detection
    if user_specs.get("manufacturer"):
        set_field("manufacturer", user_specs["manufacturer"], "user_provided", 1.0)
    else:
        for mfg in KNOWN_MANUFACTURERS:
            if re.search(rf"\b{re.escape(mfg.lower())}\b", lower):
                set_field("manufacturer", mfg, "extracted", 0.92)
                break

    # 3. MPN / Model code extraction
    if user_specs.get("mpn"):
        set_field("mpn", str(user_specs["mpn"]).upper().strip(), "user_provided", 1.0)
    else:
        mpn_patterns = [
            r"\b(6[0-9]{3}(?:-[0-9A-Z]{2,5})?)\b",            # 6205-2RS, 6308
            r"\b(3[0-9]{4}(?:-[A-Z0-9]+)?)\b",                # 30207
            r"\b(AF[0-9]{2}-[0-9]{2}-[0-9]{2})\b",            # AF16-30-10
            r"\b(6ES7[0-9A-Z-]+)\b",                          # Siemens PLC
            r"\b(CPU\s*1214C)\b",                             # S7-1200 CPU
            r"\b([A-Z]{1,3}-[0-9]{2,4}[A-Z]?)\b",             # B-52, V-100
            r"\b(MFS-[0-9A-Z]+|GRF-[0-9A-Z]+|PRK-[0-9A-Z]+|FST-[0-9A-Z]+|RXR-[0-9A-Z]+|CG-[0-9A-Z]+|KRS-[0-9A-Z]+)\b",
            r"\b(1[A-Z]{2}[0-9]{4}-[0-9A-Z]+)\b",             # Siemens motor code
            r"\b(VUVG-[A-Z0-9-]+|MFH-[0-9-]+)\b",             # Festo valves
        ]
        for pat in mpn_patterns:
            m = re.search(pat, text, re.IGNORECASE)
            if m:
                set_field("mpn", re.sub(r"\s+", " ", m.group(1).upper().strip()), "extracted", 0.94)
                break

    # 4. Dimensions: IDxODxW shorthand (e.g. 25x52x15 mm)
    dim_triple = re.search(r"(\d+(?:\.\d+)?)\s*[x×X]\s*(\d+(?:\.\d+)?)\s*[x×X]\s*(\d+(?:\.\d+)?)\s*(mm|cm|in|inch)?", text)
    if dim_triple:
        unit = dim_triple.group(4) or "mm"
        set_field("bore_mm", _to_mm(float(dim_triple.group(1)), unit), "extracted", 0.91, "mm")
        set_field("outer_diameter_mm", _to_mm(float(dim_triple.group(2)), unit), "extracted", 0.91, "mm")
        set_field("width_mm", _to_mm(float(dim_triple.group(3)), unit), "extracted", 0.91, "mm")

    # Individual named dimensions
    for key, regex in [
        ("bore_mm", r"(?:bore|id|inner\s*dia(?:meter)?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(mm|cm|in|inch)?"),
        ("outer_diameter_mm", r"(?:od|outer\s*dia(?:meter)?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(mm|cm|in|inch)?"),
        ("width_mm", r"(?:width|thick(?:ness)?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(mm|cm|in|inch)?"),
        ("shaft_mm", r"(?:shaft(?:\s*dia(?:meter)?)?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(mm|cm|in|inch)?"),
    ]:
        if key not in fields:
            m = re.search(regex, lower)
            if m:
                unit = m.group(2) or "mm"
                set_field(key, _to_mm(float(m.group(1)), unit), "extracted", 0.89, "mm")

    # 5. Voltage / Power / Pressure / RPM
    m_volt = re.search(r"(\d{2,4})\s*(?:v|volt|volts|vac|vdc)\b", lower)
    if m_volt:
        set_field("voltage_v", int(m_volt.group(1)), "extracted", 0.93, "V")

    m_pow = re.search(r"(\d+(?:\.\d+)?)\s*(kw|hp|bhp|watts?)\b", lower)
    if m_pow:
        set_field("power_kw", _to_kw(float(m_pow.group(1)), m_pow.group(2)), "extracted", 0.92, "kW")

    m_press = re.search(r"(\d+(?:\.\d+)?)\s*(bar|psi|mpa)\b", lower)
    if m_press:
        set_field("pressure_bar", _to_bar(float(m_press.group(1)), m_press.group(2)), "extracted", 0.90, "bar")

    m_rpm = re.search(r"(\d{3,5})\s*rpm\b", lower)
    if m_rpm:
        set_field("speed_rpm", int(m_rpm.group(1)), "extracted", 0.90, "RPM")

    # 6. Quantity extraction
    if user_specs.get("quantity"):
        set_field("quantity", int(user_specs["quantity"]), "user_provided", 1.0, "pcs")
    else:
        m_qty = re.search(r"\b(\d{1,3})\s*(?:pcs?|pieces?|nos?|units?|qty)\b", lower)
        if m_qty:
            set_field("quantity", int(m_qty.group(1)), "extracted", 0.86, "pcs")

    # 7. Urgency extraction
    if any(w in lower for w in ["stopped", "breakdown", "down", "emergency", "critical", "urgent halt"]):
        set_field("urgency", "production_stopped", "inferred", 0.91)
    elif any(w in lower for w in ["urgent", "asap", "today", "immediately"]):
        set_field("urgency", "high", "inferred", 0.84)

    # 8. Condition preference
    if "refurb" in lower or "reusable" in lower:
        set_field("condition_pref", "refurbished", "extracted", 0.88)
    elif "oem" in lower or "genuine" in lower:
        set_field("condition_pref", "new_oem", "extracted", 0.88)

    # Overlay explicit user-provided specs
    for k, v in user_specs.items():
        if k in ("bore_mm", "outer_diameter_mm", "width_mm", "shaft_mm", "voltage_v", "power_kw", "pressure_bar", "speed_rpm"):
            if v is not None and str(v).strip() != "":
                try:
                    num = float(v)
                    unit = "mm" if k.endswith("_mm") else ("V" if k == "voltage_v" else ("kW" if k == "power_kw" else ("bar" if k == "pressure_bar" else "RPM")))
                    set_field(k, num, "user_provided", 1.0, unit)
                except ValueError:
                    pass
        elif k == "material" and v:
            set_field("material", str(v), "user_provided", 1.0)

    # 9. Identify missing critical fields so buyer sees what needs confirmation
    missing: list[str] = []
    cat = fields.get("category", {}).get("value", "")
    if "mpn" not in fields:
        missing.append("mpn (manufacturer part number)")
    if cat == "Bearings":
        for ck in ("bore_mm", "outer_diameter_mm", "width_mm"):
            if ck not in fields:
                missing.append(ck)
    elif cat == "Motors & Drives":
        for ck in ("power_kw", "voltage_v"):
            if ck not in fields:
                missing.append(ck)
    elif cat == "Electrical & Automation":
        if "voltage_v" not in fields:
            missing.append("voltage_v")
    elif cat == "Hydraulics":
        if "pressure_bar" not in fields:
            missing.append("pressure_bar")
    elif cat == "Seals & Gaskets":
        if "shaft_mm" not in fields:
            missing.append("shaft_mm")

    # Alias expansions found
    expansions: list[str] = []
    for base, syns in ALIAS_MAP.items():
        if base in lower or any(s in lower for s in syns):
            expansions.extend([s for s in syns if s not in expansions][:4])

    engine_mode = "deterministic_local"
    llm_key_present = bool(os.environ.get("GEMINI_API_KEY", "").strip())

    return {
        "engine": engine_mode,
        "llm_configured": llm_key_present,
        "fields": fields,
        "missing_critical_fields": missing,
        "alias_expansions": expansions,
        "safety_notice": "AI extraction assists discovery only. Engineering compatibility requires verified specifications and qualified human approval.",
        "overall_confidence": round(
            sum(f["confidence"] for f in fields.values()) / max(1, len(fields)), 2
        ) if fields else 0.0,
    }


def _compute_age_days(confirmed_at: str) -> float:
    try:
        dt = datetime.fromisoformat(confirmed_at.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        now = datetime.now(timezone.utc)
        return max(0.0, round((now - dt).total_seconds() / 86400.0, 2))
    except Exception:
        return 30.0


def _freshness_info(age_days: float) -> tuple[str, float]:
    """Return (label, stock_confidence_component 0..1)."""
    if age_days <= 2:
        return "fresh", 1.00
    if age_days <= 7:
        return "recent", 0.85
    if age_days <= 14:
        return "aging", 0.65
    return "stale", 0.30


def _tokenize(text: str) -> set[str]:
    clean = re.sub(r"[^a-z0-9]+", " ", (text or "").lower())
    stop = {"the", "and", "for", "with", "need", "urgently", "required", "unit", "units", "pcs", "part", "spare", "replacement", "from", "our", "line"}
    return {t for t in clean.split() if len(t) >= 2 and t not in stop}


def run_matching_engine(
    request_row: dict[str, Any],
    listings: list[dict[str, Any]],
) -> dict[str, Any]:
    """Execute the full 7-stage matching pipeline and return ranked candidates + excluded items."""
    req_mpn = request_row.get("mpn") or ""
    req_free = request_row.get("free_text") or ""
    req_title = request_row.get("title") or ""
    req_cat = (request_row.get("category") or "").strip().lower()
    req_mfg = (request_row.get("manufacturer") or "").strip().lower()
    req_qty = int(request_row.get("quantity") or 1)
    req_lat = float(request_row.get("lat") or 21.1162)
    req_lon = float(request_row.get("lon") or 78.9963)
    req_cond = (request_row.get("condition_pref") or "any").lower()

    extracted = {}
    if isinstance(request_row.get("extracted_json"), str):
        try:
            extracted = json.loads(request_row["extracted_json"])
        except Exception:
            extracted = {}
    elif isinstance(request_row.get("extracted_json"), dict):
        extracted = request_row["extracted_json"]

    user_specs = {}
    if isinstance(request_row.get("specs_json"), str):
        try:
            user_specs = json.loads(request_row["specs_json"])
        except Exception:
            user_specs = {}
    elif isinstance(request_row.get("specs_json"), dict):
        user_specs = request_row["specs_json"]

    req_fields: dict[str, Any] = {}
    for k, meta in (extracted.get("fields") or {}).items():
        req_fields[k] = meta.get("value") if isinstance(meta, dict) else meta
    for k, v in user_specs.items():
        if v is not None and str(v).strip() != "":
            req_fields[k] = v
    if req_mpn:
        req_fields["mpn"] = req_mpn
    if req_cat and "category" not in req_fields:
        req_fields["category"] = request_row.get("category")
    if req_mfg and "manufacturer" not in req_fields:
        req_fields["manufacturer"] = request_row.get("manufacturer")

    norm_req_mpn = normalize_mpn(str(req_fields.get("mpn") or ""))
    req_tokens = _tokenize(f"{req_title} {req_free} {req_mpn} {req_mfg} {req_cat}")
    # Expand request tokens with aliases
    expanded_tokens = set(req_tokens)
    joined_req = f"{req_title} {req_free}".lower()
    for base, syns in ALIAS_MAP.items():
        if base in joined_req or any(s in joined_req for s in syns):
            expanded_tokens.add(base)
            for s in syns:
                expanded_tokens.update(_tokenize(s))

    ranked: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []

    for item in listings:
        part_mpn = item.get("mpn") or ""
        norm_part_mpn = normalize_mpn(part_mpn)
        part_cat = (item.get("category") or "").strip().lower()
        part_mfg = (item.get("manufacturer") or "").strip().lower()
        part_attrs: dict[str, dict[str, Any]] = item.get("attributes") or {}
        aliases = item.get("aliases") or []
        qty_avail = int(item.get("quantity") or 0)
        status = item.get("status") or "active"
        age_days = _compute_age_days(item.get("confirmed_at") or item.get("updated_at") or "")
        freshness_label, base_stock_conf = _freshness_info(age_days)
        dist_km = haversine_km(req_lat, req_lon, float(item.get("lat") or 21.1162), float(item.get("lon") or 78.9963))

        matched_fields: list[str] = []
        missing_fields: list[str] = []
        conflicts: list[str] = []

        # Token similarity for retrieval
        part_text = f"{item.get('canonical_name','')} {part_mpn} {item.get('model','')} {part_mfg} {part_cat} {item.get('description','')} {' '.join(aliases)}"
        part_tokens = _tokenize(part_text)
        overlap = expanded_tokens.intersection(part_tokens)
        token_score = len(overlap) / max(1, min(len(req_tokens) or 1, 8))
        token_score = min(1.0, token_score)

        # Determine exact MPN match
        exact_mpn = bool(norm_req_mpn and norm_part_mpn and norm_req_mpn == norm_part_mpn)
        partial_mpn = bool(
            not exact_mpn
            and norm_req_mpn
            and norm_part_mpn
            and (norm_req_mpn in norm_part_mpn or norm_part_mpn in norm_req_mpn)
            and len(min(norm_req_mpn, norm_part_mpn, key=len)) >= 4
        )
        same_cat = bool(req_cat and part_cat and (req_cat == part_cat or req_cat in part_cat or part_cat in req_cat))
        same_mfg = bool(req_mfg and part_mfg and (req_mfg in part_mfg or part_mfg in req_mfg))
        mfg_mismatch = bool(req_mfg and part_mfg and not same_mfg)
        part_cond = (item.get("condition") or "new_oem").lower()
        cond_mismatch = bool(
            req_cond not in ("", "any")
            and part_cond != req_cond
            and (req_cond in ("new_oem", "oem") or part_cond in ("refurbished", "reusable_inspected", "aftermarket"))
        )

        if exact_mpn:
            matched_fields.append(f"MPN exact: {part_mpn}")
        elif partial_mpn:
            matched_fields.append(f"MPN partial: {part_mpn}")
        if same_cat:
            matched_fields.append(f"Category: {item.get('category')}")
        if same_mfg:
            matched_fields.append(f"Manufacturer: {item.get('manufacturer')}")
        elif mfg_mismatch:
            conflicts.append(
                f"Manufacturer mismatch: requested {request_row.get('manufacturer') or req_mfg.upper()}, listing is {item.get('manufacturer')}"
            )
        if overlap:
            matched_fields.append(f"Keywords: {', '.join(sorted(list(overlap))[:5])}")

        # Skip totally unrelated items early (not even worth listing in excluded unless close)
        is_relevant = exact_mpn or partial_mpn or (same_cat and token_score >= 0.15) or token_score >= 0.35
        if not is_relevant:
            continue

        # Check critical technical attributes (Hard Filter!)
        critical_conflict = False
        attr_checks = 0
        attr_hits = 0

        for ck in CRITICAL_KEYS:
            if ck in req_fields and req_fields[ck] is not None:
                attr_checks += 1
                try:
                    req_val = float(req_fields[ck])
                except (ValueError, TypeError):
                    continue
                if ck in part_attrs:
                    try:
                        cand_val = float(part_attrs[ck]["value"])
                    except (ValueError, TypeError):
                        missing_fields.append(ck)
                        continue
                    tol = 0.01 if ck in ("bore_mm", "outer_diameter_mm", "width_mm", "shaft_mm") else 0.05 * max(1.0, req_val)
                    if abs(req_val - cand_val) <= tol:
                        attr_hits += 1
                        matched_fields.append(f"{ck}={cand_val}{part_attrs[ck].get('unit','')}")
                    else:
                        critical_conflict = True
                        conflicts.append(
                            f"Critical {ck} mismatch: required {req_val}{part_attrs[ck].get('unit','')}, listing has {cand_val}{part_attrs[ck].get('unit','')}"
                        )
                else:
                    missing_fields.append(f"{ck} (not listed by supplier)")

        # Check zero stock / unavailable hard filter
        stock_blocked = qty_avail <= 0 or status == "sold_out"
        if stock_blocked:
            conflicts.append("Zero available stock / sold out")

        # Attribute match score (0..1)
        if exact_mpn:
            if critical_conflict:
                attr_score = 0.35
            elif mfg_mismatch or cond_mismatch:
                attr_score = 0.80
            elif missing_fields:
                attr_score = 0.84
            else:
                attr_score = 1.0
        elif partial_mpn:
            attr_score = 0.78 if not critical_conflict else 0.30
        else:
            attr_score = 0.45 * token_score + (0.30 if same_cat else 0.0) + (0.15 if same_mfg else 0.0)
            if attr_checks > 0:
                attr_score = 0.5 * attr_score + 0.5 * (attr_hits / attr_checks)
            attr_score = min(0.92, attr_score)

        # Stock confidence & explicit quantity status (P0 #10)
        shortfall_qty = max(0, req_qty - qty_avail)
        if qty_avail <= 0 or status == "sold_out":
            quantity_status = "out_of_stock"
            qty_factor = 0.0
        elif qty_avail < req_qty:
            quantity_status = "partial_stock"
            qty_factor = round(0.35 + 0.45 * (qty_avail / max(1, req_qty)), 3)
        else:
            quantity_status = "in_stock_full"
            qty_factor = 1.0
        stock_conf = round(base_stock_conf * qty_factor, 3)

        # Supplier verification score
        ver_status = item.get("verification_status") or "pending"
        ver_score = 1.0 if ver_status == "verified" else (0.55 if ver_status == "pending" else 0.15)

        # Proximity score (1.0 at 0km, tapering down over 50km)
        prox_score = round(max(0.05, 1.0 - (dist_km / 60.0)), 3)

        # Response reliability score
        resp_score = round(float(item.get("response_reliability") or 0.75), 3)

        # Condition check (P0 #09)
        cond_bonus = 0.0
        if req_cond not in ("", "any"):
            if part_cond == req_cond:
                matched_fields.append(f"Condition: {item.get('condition')}")
                cond_bonus = 0.02
            elif cond_mismatch:
                conflicts.append(
                    f"Condition mismatch: requested {req_cond}, listing is {item.get('condition')}"
                )

        # Exact formula from PartBridge Section 5.4
        rank_score = (
            0.40 * attr_score
            + 0.20 * stock_conf
            + 0.15 * ver_score
            + 0.15 * prox_score
            + 0.10 * resp_score
            + cond_bonus
        )
        rank_score = round(min(1.0, max(0.0, rank_score)), 4)

        # Determine match classification label (P0 #04, #05, #09)
        if stock_blocked or (critical_conflict and not same_cat):
            match_type = "excluded_hard_filter"
        elif critical_conflict:
            match_type = "requires_engineer_review"
        elif exact_mpn and not missing_fields and not mfg_mismatch and not cond_mismatch:
            match_type = "exact_match"
        elif exact_mpn and missing_fields:
            match_type = "requires_engineer_review"
        elif exact_mpn and cond_mismatch and part_cond in ("refurbished", "reusable_inspected"):
            match_type = "requires_engineer_review"
        elif exact_mpn and (mfg_mismatch or cond_mismatch):
            match_type = "possible_alternative"
        elif partial_mpn or (same_cat and attr_score >= 0.45):
            match_type = "possible_alternative"
        else:
            match_type = "requires_engineer_review"

        warnings: list[str] = []
        if freshness_label == "stale":
            warnings.append(f"Stale inventory: last confirmed {int(age_days)} days ago — confirm stock before dispatch")
        elif freshness_label == "aging":
            warnings.append(f"Aging stock data: confirmed {int(age_days)} days ago")
        if quantity_status == "partial_stock":
            warnings.append(f"Insufficient stock: supplier holds {qty_avail} of {req_qty} requested (shortfall: {shortfall_qty})")
        if mfg_mismatch:
            warnings.append(f"Different manufacturer: requested {request_row.get('manufacturer') or req_mfg.upper()}, listing is {item.get('manufacturer')}")
        if cond_mismatch:
            warnings.append(f"Condition mismatch: requested {req_cond}, listing is {item.get('condition')} — cannot be treated as exact OEM")
        if exact_mpn and missing_fields:
            warnings.append(f"Incomplete specifications: missing {', '.join(missing_fields)} — cannot classify as exact match")
        if ver_status != "verified":
            warnings.append(f"Supplier verification status: {ver_status}")
        if part_cond in ("refurbished", "reusable_inspected"):
            warnings.append("Refurbished / inspected reusable part — verify inspection report")
        if match_type != "exact_match":
            warnings.append("Discovery match only — qualified engineer must approve compatibility")

        # Separate evaluation dimensions (P1 #11)
        dimensions = {
            "identity": {
                "status": "exact_mpn" if exact_mpn else ("partial_mpn" if partial_mpn else "keyword_category"),
                "manufacturer_match": "match" if same_mfg else ("mismatch" if mfg_mismatch else "unspecified"),
            },
            "compatibility": {
                "status": "conflict" if critical_conflict else ("incomplete" if missing_fields else ("verified_specs" if attr_checks > 0 else "unverified")),
                "checked": attr_checks,
                "matched": attr_hits,
                "missing": len(missing_fields),
            },
            "condition": {
                "required": req_cond,
                "offered": item.get("condition"),
                "status": "mismatch" if cond_mismatch else ("match" if req_cond not in ("", "any") else "ok"),
            },
            "quantity": {
                "requested": req_qty,
                "available": qty_avail,
                "shortfall": shortfall_qty,
                "status": quantity_status,
            },
            "freshness": {
                "status": freshness_label,
                "age_days": age_days,
                "confirmed_at": item.get("confirmed_at") or item.get("updated_at"),
            },
            "supplier_confirmation": {
                "verification_status": ver_status,
                "confirmed": freshness_label in ("fresh", "recent") and ver_status == "verified",
            },
        }

        explanation = {
            "matched_fields": matched_fields,
            "missing_fields": missing_fields,
            "conflicts": conflicts,
            "warnings": warnings,
            "dimensions": dimensions,
            "formula": "0.40*attr + 0.20*stock + 0.15*verify + 0.15*prox + 0.10*resp",
            "components": {
                "attribute_match": round(attr_score, 3),
                "stock_confidence": round(stock_conf, 3),
                "supplier_verification": round(ver_score, 3),
                "proximity_score": round(prox_score, 3),
                "response_reliability": round(resp_score, 3),
            },
            "hard_filter_passed": not (critical_conflict or stock_blocked),
            "safety_disclaimer": "AI assists discovery; compatibility requires verified specifications and qualified human approval.",
        }

        record = {
            "listing_id": item["id"],
            "part_id": item["part_id"],
            "canonical_name": item["canonical_name"],
            "mpn": part_mpn,
            "manufacturer": item["manufacturer"],
            "category": item["category"],
            "supplier_org_id": item["supplier_org_id"],
            "supplier_name": item["supplier_name"],
            "supplier_cluster": item["cluster"],
            "verification_status": ver_status,
            "quantity": qty_avail,
            "requested_quantity": req_qty,
            "shortfall_quantity": shortfall_qty,
            "quantity_status": quantity_status,
            "unit_price": item.get("unit_price"),
            "currency": item.get("currency", "INR"),
            "condition": item["condition"],
            "bin_location": item.get("bin_location"),
            "warranty_months": item.get("warranty_months"),
            "distance_km": dist_km,
            "freshness_status": freshness_label,
            "age_days": age_days,
            "rank_score": rank_score,
            "attribute_match": round(attr_score, 3),
            "stock_confidence": round(stock_conf, 3),
            "supplier_verification": round(ver_score, 3),
            "proximity_score": round(prox_score, 3),
            "response_reliability": round(resp_score, 3),
            "match_type": match_type,
            "dimensions": dimensions,
            "explanation": explanation,
        }

        if match_type in ("excluded_hard_filter", "requires_engineer_review") and (critical_conflict or stock_blocked):
            excluded.append(record)
        else:
            ranked.append(record)

    ranked.sort(key=lambda x: (0 if x["match_type"] == "exact_match" else 1, -x["rank_score"]))
    excluded.sort(key=lambda x: (-x["rank_score"]))

    return {
        "ranked": ranked,
        "excluded_or_review": excluded,
        "total_evaluated": len(listings),
        "eligible_count": len(ranked),
        "excluded_count": len(excluded),
    }
