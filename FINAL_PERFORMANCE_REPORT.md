# PartBridge.io — Final Performance Report (`FINAL_PERFORMANCE_REPORT.md`)

## Measured Results Summary
1. **100k-Part / 10k-Supplier / 100k-Movement / 5k-RFQ SQLite WAL Benchmark:**
   - Seed: `0.24 s` · Index build: `0.089 s` · Index overhead: `5.75 MB`
   - `exact_mpn`: `5.752 ms` → **`0.003 ms`** (`1,917×`)
   - `movements_by_part`: `3.451 ms` → **`0.004 ms`** (`862×`, temp B-tree eliminated)
   - `rfqs_by_buyer_state`: `0.095 ms` → **`0.014 ms`** (`6.8×`)
2. **Live FastAPI HTTP Benchmark (8 endpoints, 160 total requests, 0 errors):**
   - Steady-state p50: **`3.80 ms – 12.81 ms`**
   - Throughput: **`37.8 – 185.8 RPS`**
3. **Frontend Production Build (`vite v6.4.6`):**
   - Main bundle: **`476.06 kB`** (`115.70 kB` gzip) — down ~72% from `1,700.61 kB`
   - Lazy `EnterpriseHubView` chunk: **`22.34 kB`** (`6.18 kB` gzip)

## Why Score Is `79 / 100`
- Distributed `k6` load tests (`50 / 100 / 250` VUs) have not been executed (`tests/load/partbridge_k6.js` is ready, `k6` CLI not installed locally).
- PostgreSQL `EXPLAIN ANALYZE` with `pg_trgm` / `tsvector` / `pgvector` HNSW has not been run on a live Postgres server.
