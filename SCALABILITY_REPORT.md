# PartBridge.io — Scalability Engineering Report (`SCALABILITY_REPORT.md`)

## 1. Architecture Decision: Keep the Modular Monolith
Measured benchmarks confirm a single FastAPI modular monolith with proper indexing handles 100k+ parts and 100k+ stock movements in sub-millisecond indexed queries. Microservices are **not** justified at this stage.

## 2. Verified Engineering Insights & Optimizations
1. **Secondary Composite Indexes:** Cut `exact_mpn` lookup from `5.752 ms` → `0.003 ms` (`1,917×`) and `movements_by_part` from `3.451 ms` → `0.004 ms` (`862×`, eliminating temp B-tree sort) for only **`5.75 MB`** index overhead.
2. **SQLite `LIKE` Finding:** Default case-insensitive `LIKE` in SQLite triggers a covering-index scan (`3.859 ms` at 100k parts) rather than a B-tree range seek. In production PostgreSQL, `pg_trgm` GIN indexes (`backend/postgres_schema.sql`) solve both prefix and fuzzy substring queries efficiently.
3. **Bounded In-Process TTL Cache (`backend/ttl_cache.py`):** Thread-safe LRU + TTL cache (`max_size=128`, `ttl=15s`) for non-sensitive read-heavy reference aggregates. Never used for auth, permissions, or mutable financial records.
4. **Frontend Code Splitting:** Main JS bundle reduced by **~72%** (`1,700.61 kB` → `476.06 kB`), with `EnterpriseHubView` lazy-loaded (`22.34 kB`).

## 3. Scaling Path (Trigger-Based, Not Premature)
- **Trigger 1 (>100k SKUs / multi-replica):** Switch to PostgreSQL 16 (`backend/postgres_schema.sql`) with `pg_trgm` + `tsvector` GIN indexes and PgBouncer pooling.
- **Trigger 2 (>2 concurrent API replicas):** Back rate limiting & cache with Redis (`REDIS_URL`).
- **Trigger 3 (>500k SKUs / semantic SLA):** Enable `pgvector` HNSW index before evaluating dedicated OpenSearch clusters.

## 4. Honest Unverified Targets
- Distributed `k6` concurrency runs (`50 / 100 / 250` VUs) require the `k6` binary against a staging PostgreSQL deployment (`tests/load/partbridge_k6.js` is ready).
- These benchmarks represent measured local test scenarios, not production SLA guarantees.
