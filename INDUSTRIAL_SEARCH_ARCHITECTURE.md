# PartBridge.io — Industrial Universal Search Architecture

> Implemented in `backend/search_engine.py`, `backend/hybrid_search.py`, and exposed via `/api/search/universal`, `/api/search/compatibility`, `/api/catalog/duplicates`, and `/api/search/feedback`.

## 1. Pipeline Overview
```
Raw User Query ("skf india 6205-2rs 25x52x15mm bore 25mm")
   │
   ▼ 1. Safe Query Normalization (normalize_query)
      - Unicode NFKC, whitespace/punctuation collapse
      - Manufacturer alias resolution ("skf india" -> "SKF")
      - Unit/spec extraction (bore_mm, outer_diameter_mm, width_mm, voltage_v, power_kw, pressure_bar)
      - Safe identifier normalization (6205-2RS -> 62052RS, 6205-ZZ -> 6205ZZ — ZERO suffix collision)
      - Synonym expansion (bearing <-> ball bearing <-> deep groove)
   │
   ▼ 2. Parallel Retrieval Channels
      - Channel A: Exact & Prefix MPN/OEM / Word-Start
      - Channel B: Fuzzy (Levenshtein + Jaro-Winkler + Character 3-gram Jaccard)
      - Channel C: Lexical Okapi BM25 (k1=1.5, b=0.75) with synonym tokens
      - Channel D: Structured Filters (manufacturer, category, bore_mm, voltage_v, pressure_bar)
      - Channel E (Postgres prod): pg_trgm GIN + tsvector + optional pgvector HNSW
   │
   ▼ 3. Reciprocal Rank Fusion (RRF, k=60)
      - Never sums uncalibrated raw similarity scores across heterogeneous scales
   │
   ▼ 4. Mandatory 5-Class Engineering Compatibility Engine
      1. exact_verified_match
      2. potential_compatible_alternative
      3. similar_unverified
      4. incompatible (hard bore/OD/width/voltage/power/pressure conflict)
      5. insufficient_information
      * safe_for_auto_substitute is ALWAYS False — engineering sign-off required.
   │
   ▼ 5. Search Feedback Learning Store (`search_feedback_events`)
      - Captures query, returned IDs, selection/rejection, compatibility verdict, latency_ms, model_version
      - Prepares labeled dataset for future LightGBM/LambdaMART LTR training
```

## 2. Real Bug Caught & Fixed During Verification
- Initial base-series regex parsed `6205-2RS` after hyphen removal (`62052RS`), extracting `"62052"` instead of `"6205"`. Fixed by splitting on identifier separators (`-`, `_`, `/`, space) **before** normalization so `6205-2RS` and `6205-ZZ` share base series `6205` (`potential_compatible_alternative`) while remaining strictly distinct on exact match.
