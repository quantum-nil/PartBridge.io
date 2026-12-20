"""PartBridge.io Industrial Universal Search, Compatibility & Deduplication Engine.

Implements publicly documented IR and industrial catalog intelligence algorithms:
- Safe Unicode/punctuation/unit/manufacturer-alias query normalization
  (preserves meaningful identifier suffixes so 6205-2RS != 6205-ZZ on exact match)
- Parallel retrieval: Exact MPN/OEM, Fuzzy (Levenshtein + Jaro-Winkler + Trigram),
  Lexical (Okapi BM25), and Structured Technical Attribute matching
- Reciprocal Rank Fusion (RRF, k=60) — never mixes uncalibrated raw scales
- Mandatory 5-class Engineering Compatibility Engine:
    exact_verified_match | potential_compatible_alternative | similar_unverified
    | incompatible | insufficient_information
- Manufacturer-aware Duplicate Material Detection & Search Feedback LTR store
"""

from __future__ import annotations

import json
import re
import time
import unicodedata
import uuid
from datetime import datetime, timezone
from typing import Any

from hybrid_search import bm25_scores, tokenize, trigram_jaccard, trigrams

MODEL_VERSION = "industrial-universal-rrf-v1.0"

MANUFACTURER_ALIASES: dict[str, str] = {
    "skf": "SKF",
    "skf india": "SKF",
    "skf bearings": "SKF",
    "grundfos": "Grundfos",
    "grundfos pumps": "Grundfos",
    "siemens": "Siemens",
    "siemens ag": "Siemens",
    "timken": "Timken",
    "fag": "FAG",
    "schaeffler": "Schaeffler",
    "fenner": "Fenner",
    "festo": "Festo",
    "smc": "SMC",
    "parker": "Parker",
    "abb": "ABB",
    "schneider": "Schneider Electric",
    "schneider electric": "Schneider Electric",
}

SYNONYM_GROUPS: list[tuple[str, ...]] = [
    ("bearing", "ball bearing", "deep groove", "dgb"),
    ("seal", "mechanical seal", "shaft seal", "gasket"),
    ("motor", "induction motor", "electric motor"),
    ("plc", "controller", "cpu", "automation"),
    ("belt", "v-belt", "vee belt"),
    ("valve", "solenoid valve", "pneumatic valve"),
    ("pump", "impeller", "centrifugal pump"),
]

_UNIT_PATTERNS = {
    "bore_mm": re.compile(r"\bbore\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(?:mm)?\b", re.I),
    "power_kw": re.compile(r"\b(\d+(?:\.\d+)?)\s*kw\b", re.I),
    "voltage_v": re.compile(r"\b(\d+(?:\.\d+)?)\s*v(?:ac|dc)?\b", re.I),
    "pressure_bar": re.compile(r"\b(\d+(?:\.\d+)?)\s*bar\b", re.I),
    "diameter_mm": re.compile(r"\b(\d+(?:\.\d+)?)\s*mm\b", re.I),
    "dims_3d": re.compile(r"\b(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:mm)?\b", re.I),
}


def safe_normalize_identifier(code: str) -> str:
    """Normalize an MPN/OEM code without discarding meaningful alphanumeric suffixes.

    Strips whitespace, hyphens, slashes, and underscores only for case-insensitive
    comparison while keeping EVERY letter and digit (e.g. 6205-2RS -> 62052RS,
    6205-ZZ -> 6205ZZ, so they NEVER collide as falsely identical).
    """
    nfkc = unicodedata.normalize("NFKC", code or "")
    return re.sub(r"[\s\-_/\.]+", "", nfkc).upper().strip()


def normalize_query(raw_query: str) -> dict[str, Any]:
    """Normalize user query: Unicode, whitespace, punctuation, manufacturer alias, units, specs."""
    nfkc = unicodedata.normalize("NFKC", raw_query or "").strip()
    collapsed = re.sub(r"\s+", " ", nfkc)
    lower = collapsed.lower()

    # Extract structured technical attributes
    specs: dict[str, Any] = {}
    m_3d = _UNIT_PATTERNS["dims_3d"].search(collapsed)
    if m_3d:
        specs["bore_mm"] = float(m_3d.group(1))
        specs["outer_diameter_mm"] = float(m_3d.group(2))
        specs["width_mm"] = float(m_3d.group(3))
    for key in ("bore_mm", "power_kw", "voltage_v", "pressure_bar"):
        m = _UNIT_PATTERNS[key].search(collapsed)
        if m and key not in specs:
            specs[key] = float(m.group(1))

    # Resolve manufacturer aliases
    detected_mfg: str | None = None
    for alias, canonical in sorted(MANUFACTURER_ALIASES.items(), key=lambda kv: -len(kv[0])):
        if re.search(rf"\b{re.escape(alias)}\b", lower):
            detected_mfg = canonical
            break

    # Extract candidate MPN tokens (tokens containing digits, length >= 2)
    mpn_candidates = [
        safe_normalize_identifier(tok)
        for tok in re.findall(r"[A-Za-z0-9]+(?:[-_/][A-Za-z0-9]+)*", collapsed)
        if any(ch.isdigit() for ch in tok) and len(tok) >= 2
    ]

    # Expand synonyms safely (never altering exact MPNs)
    synonyms: list[str] = []
    for group in SYNONYM_GROUPS:
        if any(term in lower for term in group):
            for term in group:
                if term not in lower and term not in synonyms:
                    synonyms.append(term)

    return {
        "raw": raw_query,
        "normalized": lower,
        "tokens": tokenize(lower),
        "manufacturer": detected_mfg,
        "mpn_candidates": mpn_candidates,
        "extracted_specs": specs,
        "synonyms": synonyms[:6],
    }


def levenshtein_distance(a: str, b: str) -> int:
    """Iterative O(min(|a|,|b|)) Levenshtein edit distance."""
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        curr = [i]
        for j, cb in enumerate(b, start=1):
            cost = 0 if ca == cb else 1
            curr.append(min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost))
        prev = curr
    return prev[-1]


def levenshtein_similarity(a: str, b: str) -> float:
    a_s, b_s = (a or "").lower(), (b or "").lower()
    if not a_s or not b_s:
        return 0.0
    max_len = max(len(a_s), len(b_s))
    return round(1.0 - (levenshtein_distance(a_s, b_s) / max_len), 4)


def jaro_winkler_similarity(s1: str, s2: str, prefix_weight: float = 0.1) -> float:
    """Standard Jaro-Winkler similarity (0.0..1.0), favoring matching prefixes."""
    a, b = (s1 or "").lower(), (s2 or "").lower()
    if a == b:
        return 1.0 if a else 0.0
    if not a or not b:
        return 0.0
    match_dist = max(0, max(len(a), len(b)) // 2 - 1)
    a_matches = [False] * len(a)
    b_matches = [False] * len(b)
    matches = 0
    for i, ch in enumerate(a):
        start = max(0, i - match_dist)
        end = min(len(b), i + match_dist + 1)
        for j in range(start, end):
            if not b_matches[j] and b[j] == ch:
                a_matches[i] = True
                b_matches[j] = True
                matches += 1
                break
    if matches == 0:
        return 0.0
    t = 0
    k = 0
    for i in range(len(a)):
        if a_matches[i]:
            while not b_matches[k]:
                k += 1
            if a[i] != b[k]:
                t += 1
            k += 1
    transpositions = t / 2.0
    jaro = (matches / len(a) + matches / len(b) + (matches - transpositions) / matches) / 3.0
    prefix = 0
    for i in range(min(4, len(a), len(b))):
        if a[i] == b[i]:
            prefix += 1
        else:
            break
    return round(jaro + prefix * prefix_weight * (1.0 - jaro), 4)


def evaluate_engineering_compatibility(
    query_info: dict[str, Any],
    candidate: dict[str, Any],
    candidate_attrs: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Mandatory 5-class Engineering Compatibility Engine.

    NEVER treats semantic/fuzzy similarity alone as proof of interchangeability.
    Returns one of:
      - exact_verified_match
      - potential_compatible_alternative
      - similar_unverified
      - incompatible
      - insufficient_information
    """
    attrs = candidate_attrs or candidate.get("attrs") or {}
    req_specs = query_info.get("extracted_specs") or {}
    cand_mpn = safe_normalize_identifier(candidate.get("mpn") or "")
    q_mpns = query_info.get("mpn_candidates") or []

    reasons: list[str] = []
    conflicts: list[str] = []

    # 1. Hard dimensional / electrical / pressure constraints
    if "bore_mm" in req_specs and "bore_mm" in attrs:
        if abs(float(req_specs["bore_mm"]) - float(attrs["bore_mm"])) > 0.1:
            conflicts.append(f"Bore conflict: required {req_specs['bore_mm']} mm vs candidate {attrs['bore_mm']} mm")
        else:
            reasons.append(f"Bore matches ({attrs['bore_mm']} mm)")
    if "outer_diameter_mm" in req_specs and "outer_diameter_mm" in attrs:
        if abs(float(req_specs["outer_diameter_mm"]) - float(attrs["outer_diameter_mm"])) > 0.2:
            conflicts.append(f"OD conflict: required {req_specs['outer_diameter_mm']} mm vs candidate {attrs['outer_diameter_mm']} mm")
    if "width_mm" in req_specs and "width_mm" in attrs:
        if abs(float(req_specs["width_mm"]) - float(attrs["width_mm"])) > 0.2:
            conflicts.append(f"Width conflict: required {req_specs['width_mm']} mm vs candidate {attrs['width_mm']} mm")
    if "voltage_v" in req_specs and "voltage_v" in attrs:
        if abs(float(req_specs["voltage_v"]) - float(attrs["voltage_v"])) > 5.0:
            conflicts.append(f"Voltage conflict: required {req_specs['voltage_v']} V vs candidate {attrs['voltage_v']} V")
        else:
            reasons.append(f"Voltage matches ({attrs['voltage_v']} V)")
    if "power_kw" in req_specs and "power_kw" in attrs:
        if float(attrs["power_kw"]) < float(req_specs["power_kw"]) * 0.98:
            conflicts.append(f"Power shortfall: required {req_specs['power_kw']} kW vs candidate {attrs['power_kw']} kW")
        else:
            reasons.append(f"Power rating adequate ({attrs['power_kw']} kW)")
    if "pressure_bar" in req_specs and "pressure_bar" in attrs:
        if float(attrs["pressure_bar"]) < float(req_specs["pressure_bar"]):
            conflicts.append(f"Pressure rating insufficient: required {req_specs['pressure_bar']} bar vs candidate {attrs['pressure_bar']} bar")
        else:
            reasons.append(f"Pressure rating adequate ({attrs['pressure_bar']} bar)")

    if conflicts:
        return {
            "verdict": "incompatible",
            "safe_for_auto_substitute": False,
            "conflicts": conflicts,
            "reasons": reasons,
        }

    # 2. Exact MPN check (strict, preserving suffixes like 2RS vs ZZ)
    if cand_mpn and cand_mpn in q_mpns:
        reasons.append(f"Exact MPN match ({candidate.get('mpn')})")
        return {
            "verdict": "exact_verified_match",
            "safe_for_auto_substitute": False,  # Always require engineering sign-off
            "conflicts": [],
            "reasons": reasons,
        }

    # 3. Same base MPN family with different suffix (e.g. 6205-2RS vs 6205-ZZ)
    cand_raw = str(candidate.get("mpn") or "").strip().upper()
    cand_base_part = re.split(r"[\s\-_/]+", cand_raw, maxsplit=1)[0]
    for q_tok in re.findall(r"[A-Za-z0-9]+(?:[-_/][A-Za-z0-9]+)*", str(query_info.get("raw") or "")):
        if not any(ch.isdigit() for ch in q_tok):
            continue
        q_base_part = re.split(r"[\s\-_/]+", q_tok.upper(), maxsplit=1)[0]
        if len(cand_base_part) >= 3 and cand_base_part == q_base_part and cand_mpn != safe_normalize_identifier(q_tok):
            reasons.append(f"Same base series ({cand_base_part}), different suffix ({candidate.get('mpn')}) — verify seal/clearance")
            return {
                "verdict": "potential_compatible_alternative",
                "safe_for_auto_substitute": False,
                "conflicts": [],
                "reasons": reasons,
            }

    # 4. If query specified hard specs but candidate has no matching attributes -> insufficient_information
    if req_specs and not any(k in attrs for k in req_specs):
        return {
            "verdict": "insufficient_information",
            "safe_for_auto_substitute": False,
            "conflicts": [],
            "reasons": ["Candidate lacks structured specifications to verify requested parameters"],
        }

    if reasons:
        return {
            "verdict": "potential_compatible_alternative",
            "safe_for_auto_substitute": False,
            "conflicts": [],
            "reasons": reasons,
        }

    return {
        "verdict": "similar_unverified",
        "safe_for_auto_substitute": False,
        "conflicts": [],
        "reasons": ["Text/lexical similarity only — engineering verification required"],
    }


def universal_search(
    raw_query: str,
    documents: list[dict[str, Any]],
    manufacturer_filter: str | None = None,
    category_filter: str | None = None,
    extra_specs: dict[str, Any] | None = None,
    limit: int = 20,
    rrf_k: int = 60,
) -> dict[str, Any]:
    """Full Industrial Universal Search Pipeline (Exact + Fuzzy + BM25 + RRF + Compatibility)."""
    t0 = time.perf_counter()
    q_info = normalize_query(raw_query)
    if extra_specs:
        q_info["extracted_specs"] = {**q_info["extracted_specs"], **extra_specs}

    # Structured pre-filtering
    pool = documents
    if manufacturer_filter:
        mf = manufacturer_filter.strip().lower()
        pool = [d for d in pool if str(d.get("manufacturer") or "").lower() == mf]
    if category_filter:
        cf = category_filter.strip().lower()
        pool = [d for d in pool if str(d.get("category") or "").lower() == cf]

    if not q_info["normalized"] or not pool:
        return {
            "query": raw_query,
            "normalized": q_info,
            "model_version": MODEL_VERSION,
            "total": 0,
            "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
            "results": [],
        }

    q_norm = q_info["normalized"]
    q_id_norm = safe_normalize_identifier(raw_query)
    q_tokens = q_info["tokens"]
    q_grams = trigrams(q_norm)
    doc_texts = [str(d.get("search_text") or f"{d.get('mpn','')} {d.get('title','')} {d.get('manufacturer','')}") for d in pool]
    doc_tokens_list = [tokenize(t) for t in doc_texts]

    # Channel A: Exact & Prefix MPN/OEM
    exact_hits: list[tuple[int, float]] = []
    for idx, d in enumerate(pool):
        c_mpn = safe_normalize_identifier(d.get("mpn") or "")
        title_l = str(d.get("title") or "").lower()
        score = 0.0
        if c_mpn and c_mpn in q_info["mpn_candidates"]:
            score = 100.0
        elif c_mpn and q_id_norm and c_mpn == q_id_norm:
            score = 100.0
        elif c_mpn and q_id_norm and c_mpn.startswith(q_id_norm):
            score = 88.0 - min(10.0, len(c_mpn) - len(q_id_norm))
        elif title_l.startswith(q_norm):
            score = 80.0
        elif any(w.startswith(q_norm) for w in re.split(r"[\s\-/,]+", title_l) if w):
            score = 70.0
        elif len(q_tokens) > 1 and all(t in doc_texts[idx].lower() for t in q_tokens):
            score = 74.0
        if score > 0:
            exact_hits.append((idx, score))
    exact_hits.sort(key=lambda x: -x[1])
    exact_rank = {idx: r for r, (idx, _) in enumerate(exact_hits, start=1)}

    # Channel B: Fuzzy (Trigram Jaccard + Jaro-Winkler + Levenshtein on short query tokens)
    fuzzy_hits: list[tuple[int, float]] = []
    if len(q_norm) >= 2:
        for idx, d in enumerate(pool):
            head = f"{d.get('mpn','')} {d.get('title','')} {d.get('manufacturer','')}"
            tj = trigram_jaccard(q_grams, trigrams(head))
            jw = jaro_winkler_similarity(q_norm, str(d.get("mpn") or "")) if d.get("mpn") else 0.0
            # Also word-level Levenshtein for typos like "bering" -> "bearing"
            word_sim = 0.0
            for qt in q_tokens:
                if len(qt) >= 3:
                    for wt in tokenize(head):
                        if wt[:1] == qt[:1] and abs(len(wt) - len(qt)) <= 2:
                            sim = levenshtein_similarity(qt, wt)
                            if sim > word_sim:
                                word_sim = sim
            combined_f = max(tj, jw * 0.85, word_sim * 0.8 if word_sim >= 0.72 else 0.0)
            if combined_f >= 0.14 or jw >= 0.78:
                fuzzy_hits.append((idx, combined_f))
        fuzzy_hits.sort(key=lambda x: -x[1])
    fuzzy_rank = {idx: r for r, (idx, _) in enumerate(fuzzy_hits, start=1)}
    fuzzy_score_map = dict(fuzzy_hits)

    # Channel C: Lexical BM25 (with synonym tokens at lower weight)
    bm25_query_tokens = q_tokens + tokenize(" ".join(q_info["synonyms"]))
    bm25_vals = bm25_scores(bm25_query_tokens, doc_tokens_list)
    bm25_hits = sorted([(idx, sc) for idx, sc in enumerate(bm25_vals) if sc > 0.0], key=lambda x: -x[1])
    bm25_rank = {idx: r for r, (idx, _) in enumerate(bm25_hits, start=1)}
    bm25_score_map = dict(bm25_hits)

    # Fuse via Reciprocal Rank Fusion (RRF)
    cand_indices = set(exact_rank) | set(fuzzy_rank) | set(bm25_rank)
    results: list[dict[str, Any]] = []
    for idx in cand_indices:
        d = pool[idx]
        rrf = 0.0
        channels: dict[str, Any] = {}
        if idx in exact_rank:
            rrf += 2.0 / (rrf_k + exact_rank[idx])
            channels["exact_rank"] = exact_rank[idx]
        if idx in bm25_rank:
            rrf += 1.2 / (rrf_k + bm25_rank[idx])
            channels["bm25_rank"] = bm25_rank[idx]
            channels["bm25_score"] = round(bm25_score_map[idx], 4)
        if idx in fuzzy_rank:
            rrf += 1.0 / (rrf_k + fuzzy_rank[idx])
            channels["fuzzy_rank"] = fuzzy_rank[idx]
            channels["fuzzy_score"] = round(fuzzy_score_map[idx], 4)

        # Manufacturer preference tie-breaker (calibrated rank boost)
        if q_info["manufacturer"] and str(d.get("manufacturer") or "").lower() == q_info["manufacturer"].lower():
            rrf += 0.005

        compat = evaluate_engineering_compatibility(q_info, d, d.get("attrs"))
        out = {
            **d,
            "rrf_score": round(rrf, 6),
            "channels": channels,
            "compatibility": compat,
        }
        results.append(out)

    # Sort: exact_verified_match first when identifier matched, never promote incompatible above verified matches
    verdict_order = {
        "exact_verified_match": 0,
        "potential_compatible_alternative": 1,
        "similar_unverified": 2,
        "insufficient_information": 3,
        "incompatible": 4,
    }
    results.sort(key=lambda x: (verdict_order.get(x["compatibility"]["verdict"], 3), -x["rrf_score"]))
    return {
        "query": raw_query,
        "normalized": q_info,
        "model_version": MODEL_VERSION,
        "total": len(results),
        "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        "results": results[:limit],
    }


def detect_duplicate_part_clusters(parts: list[dict[str, Any]], threshold: float = 0.84) -> list[dict[str, Any]]:
    """Manufacturer-aware duplicate material cluster detection."""
    clusters: list[dict[str, Any]] = []
    visited: set[str] = set()
    for i, a in enumerate(parts):
        aid = str(a.get("id"))
        if aid in visited:
            continue
        a_mpn = safe_normalize_identifier(a.get("mpn") or "")
        a_mfg = str(a.get("manufacturer") or "").lower()
        group = [a]
        reasons: list[str] = []
        for b in parts[i + 1 :]:
            bid = str(b.get("id"))
            if bid in visited:
                continue
            b_mpn = safe_normalize_identifier(b.get("mpn") or "")
            b_mfg = str(b.get("manufacturer") or "").lower()
            exact_dup = bool(a_mpn and a_mpn == b_mpn)
            fuzzy_dup = bool(
                a_mfg and a_mfg == b_mfg and a_mpn and b_mpn
                and jaro_winkler_similarity(a_mpn, b_mpn) >= threshold
                and abs(len(a_mpn) - len(b_mpn)) <= 1
                and a_mpn == b_mpn  # Never auto-cluster distinct suffixes like 2RS vs ZZ
            )
            name_dup = bool(
                a_mfg and a_mfg == b_mfg and not (a_mpn and b_mpn and a_mpn != b_mpn)
                and jaro_winkler_similarity(str(a.get("canonical_name") or ""), str(b.get("canonical_name") or "")) >= 0.92
            )
            if exact_dup or fuzzy_dup or name_dup:
                group.append(b)
                visited.add(bid)
                reasons.append("Exact normalized MPN" if exact_dup else "High manufacturer+name similarity")
        if len(group) > 1:
            visited.add(aid)
            clusters.append({
                "canonical_candidate_id": aid,
                "mpn": a.get("mpn"),
                "manufacturer": a.get("manufacturer"),
                "size": len(group),
                "reasons": list(dict.fromkeys(reasons)),
                "members": [{"id": m.get("id"), "mpn": m.get("mpn"), "canonical_name": m.get("canonical_name")} for m in group],
            })
    return clusters


def ensure_search_tables(conn: Any) -> None:
    conn.execute(
        """CREATE TABLE IF NOT EXISTS search_feedback_events (
            id TEXT PRIMARY KEY,
            query_text TEXT NOT NULL,
            normalized_query TEXT,
            returned_ids_json TEXT NOT NULL,
            selected_id TEXT,
            rejected_id TEXT,
            compatibility_verdict TEXT,
            latency_ms REAL,
            source TEXT NOT NULL DEFAULT 'universal_search',
            model_version TEXT NOT NULL,
            created_at TEXT NOT NULL
        )"""
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_search_fb_created ON search_feedback_events (created_at)")


def record_search_feedback(
    conn: Any,
    query_text: str,
    returned_ids: list[str],
    selected_id: str | None = None,
    rejected_id: str | None = None,
    compatibility_verdict: str | None = None,
    latency_ms: float | None = None,
    source: str = "universal_search",
) -> dict[str, Any]:
    ensure_search_tables(conn)
    fb_id = f"sfb-{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc).isoformat()
    norm = normalize_query(query_text)["normalized"]
    conn.execute(
        """INSERT INTO search_feedback_events
           (id, query_text, normalized_query, returned_ids_json, selected_id, rejected_id,
            compatibility_verdict, latency_ms, source, model_version, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (fb_id, query_text[:300], norm[:300], json.dumps(returned_ids[:25]), selected_id, rejected_id, compatibility_verdict, latency_ms, source, MODEL_VERSION, now),
    )
    return {"id": fb_id, "created_at": now, "model_version": MODEL_VERSION}
