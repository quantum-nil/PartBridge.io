"""Hybrid Lexical + Trigram + Semantic Retrieval Engine (BM25 + pg_trgm-style + RRF).

Implements independently designed, publicly documented IR algorithms:
- Okapi BM25 (k1=1.5, b=0.75) over normalized tokens
- Character 3-gram (trigram) Jaccard similarity for prefix/typo tolerance
- Exact/Prefix MPN & Word-Start matching (works from the very 1st character)
- Reciprocal Rank Fusion (RRF, k=60) combining all active retrieval channels
"""

from __future__ import annotations

import math
import re
import time
from collections import Counter
from typing import Any

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def normalize_code(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (text or "").lower())


def tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall((text or "").lower())


def trigrams(text: str) -> set[str]:
    """Build padded character 3-grams mirroring PostgreSQL pg_trgm."""
    cleaned = re.sub(r"\s+", " ", (text or "").lower().strip())
    if not cleaned:
        return set()
    padded = f"  {cleaned} "
    return {padded[i : i + 3] for i in range(max(0, len(padded) - 2))}


def trigram_jaccard(query_grams: set[str], doc_grams: set[str]) -> float:
    if not query_grams or not doc_grams:
        return 0.0
    inter = len(query_grams & doc_grams)
    if inter == 0:
        return 0.0
    union = len(query_grams | doc_grams)
    return inter / union if union else 0.0


def bm25_scores(
    query_tokens: list[str],
    doc_tokens_list: list[list[str]],
    k1: float = 1.5,
    b: float = 0.75,
) -> list[float]:
    """Compute Okapi BM25 scores for all documents."""
    n_docs = len(doc_tokens_list)
    if n_docs == 0 or not query_tokens:
        return [0.0] * n_docs

    doc_lens = [len(dt) for dt in doc_tokens_list]
    avgdl = sum(doc_lens) / n_docs if n_docs else 1.0
    if avgdl == 0:
        return [0.0] * n_docs

    # Document frequency for query terms only (fast O(N * |Q|))
    unique_q = set(query_tokens)
    tfs: list[Counter[str]] = []
    df: Counter[str] = Counter()
    for dt in doc_tokens_list:
        c = Counter(t for t in dt if t in unique_q)
        tfs.append(c)
        for term in c:
            df[term] += 1

    idf = {
        term: math.log(((n_docs - df[term] + 0.5) / (df[term] + 0.5)) + 1.0)
        for term in unique_q
    }

    scores: list[float] = []
    for i, c in enumerate(tfs):
        if not c:
            scores.append(0.0)
            continue
        dl = doc_lens[i]
        norm = k1 * (1.0 - b + b * (dl / avgdl))
        s = 0.0
        for term in unique_q:
            freq = c.get(term, 0)
            if freq > 0:
                s += idf[term] * ((freq * (k1 + 1.0)) / (freq + norm))
        scores.append(s)
    return scores


def _prefix_score(raw_q: str, q_norm: str, q_tokens: list[str], doc: dict[str, Any]) -> tuple[float, str]:
    mpn = str(doc.get("mpn") or "")
    mpn_l = mpn.lower()
    mpn_n = normalize_code(mpn)
    title_l = str(doc.get("title") or "").lower()
    aliases_l = str(doc.get("aliases") or "").lower()
    text_l = str(doc.get("search_text") or "").lower()

    if q_norm and mpn_n and mpn_n == q_norm:
        return 100.0, "Exact MPN"
    if q_norm and mpn_n and mpn_n.startswith(q_norm):
        return 92.0 - min(10.0, (len(mpn_n) - len(q_norm)) * 0.5), "MPN prefix"
    if title_l.startswith(raw_q):
        return 84.0, "Name starts with"
    title_words = [w for w in re.split(r"[\s\-/,]+", title_l) if w]
    if any(w.startswith(raw_q) for w in title_words):
        return 76.0, "Word prefix"
    if raw_q in mpn_l or (len(q_norm) >= 2 and q_norm in mpn_n):
        return 72.0, "MPN contains"
    if aliases_l and raw_q in aliases_l:
        return 66.0, "Alias match"
    if len(q_tokens) > 1:
        hits = sum(1 for t in q_tokens if t in text_l or (normalize_code(t) and normalize_code(t) in mpn_n))
        if hits == len(q_tokens):
            return 78.0, "All keywords"
        if hits > 0:
            return 35.0 + hits * 10.0, f"{hits}/{len(q_tokens)} keywords"
    if raw_q in text_l:
        return 52.0, "Keyword match"
    return 0.0, ""


def hybrid_rank(
    query: str,
    documents: list[dict[str, Any]],
    limit: int = 20,
    expanded_terms: list[str] | None = None,
    rrf_k: int = 60,
    weights: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Run hybrid BM25 + Trigram + Prefix + Semantic-Expansion search fused via RRF.

    Each document dict expects: id, title, mpn (optional), aliases (optional), search_text.
    """
    t0 = time.perf_counter()
    raw_q = (query or "").strip().lower()
    if not raw_q or not documents:
        return {
            "query": query,
            "total": 0,
            "algorithm": "hybrid_bm25_trigram_rrf_v1",
            "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
            "results": [],
        }

    w = weights or {"prefix": 1.6, "bm25": 1.2, "trigram": 1.0, "semantic": 0.9}
    q_norm = normalize_code(raw_q)
    q_tokens = tokenize(raw_q)
    q_grams = trigrams(raw_q)

    # Prepare texts
    doc_texts = [str(d.get("search_text") or f"{d.get('mpn', '')} {d.get('title', '')}") for d in documents]
    doc_tokens_list = [tokenize(txt) for txt in doc_texts]

    # Channel 1: Prefix / MPN exact & word-start
    prefix_hits: list[tuple[int, float, str]] = []
    for idx, d in enumerate(documents):
        sc, reason = _prefix_score(raw_q, q_norm, q_tokens, d)
        if sc > 0:
            prefix_hits.append((idx, sc, reason))
    prefix_hits.sort(key=lambda x: -x[1])
    prefix_rank = {idx: rank for rank, (idx, _, _) in enumerate(prefix_hits, start=1)}
    prefix_reason = {idx: reason for idx, _, reason in prefix_hits}

    # Channel 2: Okapi BM25
    bm25_vals = bm25_scores(q_tokens, doc_tokens_list)
    bm25_hits = sorted(
        [(idx, sc) for idx, sc in enumerate(bm25_vals) if sc > 0.0],
        key=lambda x: -x[1],
    )
    bm25_rank = {idx: rank for rank, (idx, _) in enumerate(bm25_hits, start=1)}
    bm25_map = dict(bm25_hits)

    # Channel 3: Trigram Jaccard (handles typos & partial MPNs like '620', 'dee', 'bering')
    trigram_hits: list[tuple[int, float]] = []
    if len(raw_q) >= 2:
        for idx, d in enumerate(documents):
            head_text = f"{d.get('mpn', '')} {d.get('title', '')} {d.get('aliases', '')}"
            j = trigram_jaccard(q_grams, trigrams(head_text))
            if j >= 0.06:
                trigram_hits.append((idx, j))
        trigram_hits.sort(key=lambda x: -x[1])
    trigram_rank = {idx: rank for rank, (idx, _) in enumerate(trigram_hits, start=1)}
    trigram_map = dict(trigram_hits)

    # Channel 4: Optional AI-expanded synonym terms
    sem_rank: dict[int, int] = {}
    sem_reason: dict[int, str] = {}
    if expanded_terms:
        sem_hits: list[tuple[int, float, str]] = []
        norm_terms = [(t, t.lower().strip(), normalize_code(t)) for t in expanded_terms if str(t).strip()]
        for idx, txt in enumerate(doc_texts):
            tl = txt.lower()
            tn = normalize_code(tl)
            matched_term = None
            cnt = 0
            for raw_t, l_t, n_t in norm_terms:
                if (l_t and l_t in tl) or (len(n_t) >= 3 and n_t in tn):
                    cnt += 1
                    matched_term = matched_term or raw_t
            if cnt > 0:
                sem_hits.append((idx, float(cnt), f"AI match: {matched_term}"))
        sem_hits.sort(key=lambda x: -x[1])
        sem_rank = {idx: rank for rank, (idx, _, _) in enumerate(sem_hits, start=1)}
        sem_reason = {idx: r for idx, _, r in sem_hits}

    # Fuse via Reciprocal Rank Fusion (RRF)
    candidate_indices = set(prefix_rank) | set(bm25_rank) | set(trigram_rank) | set(sem_rank)
    fused: list[dict[str, Any]] = []
    for idx in candidate_indices:
        rrf = 0.0
        channels: dict[str, Any] = {}
        if idx in prefix_rank:
            rrf += w["prefix"] / (rrf_k + prefix_rank[idx])
            channels["prefix_rank"] = prefix_rank[idx]
        if idx in bm25_rank:
            rrf += w["bm25"] / (rrf_k + bm25_rank[idx])
            channels["bm25_rank"] = bm25_rank[idx]
            channels["bm25_score"] = round(bm25_map[idx], 4)
        if idx in trigram_rank:
            rrf += w["trigram"] / (rrf_k + trigram_rank[idx])
            channels["trigram_rank"] = trigram_rank[idx]
            channels["trigram_score"] = round(trigram_map[idx], 4)
        if idx in sem_rank:
            rrf += w["semantic"] / (rrf_k + sem_rank[idx])
            channels["semantic_rank"] = sem_rank[idx]

        reason = (
            prefix_reason.get(idx)
            or ("BM25 lexical" if idx in bm25_rank else None)
            or ("Trigram fuzzy" if idx in trigram_rank else None)
            or sem_reason.get(idx)
            or "Match"
        )
        doc_out = dict(documents[idx])
        doc_out["rrf_score"] = round(rrf, 6)
        doc_out["score"] = round(rrf * 10000, 2)
        doc_out["match_reason"] = reason
        doc_out["channels"] = channels
        fused.append(doc_out)

    fused.sort(key=lambda x: (-x["rrf_score"], str(x.get("title") or "").lower()))
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return {
        "query": query,
        "total": len(fused),
        "algorithm": "hybrid_bm25_trigram_rrf_v1",
        "latency_ms": latency_ms,
        "results": fused[:limit],
    }
