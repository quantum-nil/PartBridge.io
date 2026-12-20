# PartBridge.io — Performance Baseline (`PERFORMANCE_BASELINE.md`)

> Every metric below was directly measured on **2026-12-20** in this environment. Zero fabricated or projected figures are claimed as achieved.

## 1. Synthetic Scale Benchmark (`scripts/benchmark_scale_100k.py`)
Dataset (clearly synthetic, run in isolated temp SQLite WAL database):
- **100,000** parts
- **10,000** suppliers
- **100,000** stock movement records
- **5,000** RFQ records
- Seed time: **`0.24 s`** · Index build time: **`0.089 s`**
- DB size before indexes: **`10.02 MB`** (`10,018,816 B`) → after indexes: **`15.77 MB`** (`15,769,600 B`, overhead **`5.75 MB`**)

### Before vs. After Secondary Indexing (30 iterations/query)

| Query | Before p50 (ms) | Before p95 (ms) | After p50 (ms) | After p95 (ms) | Plan Change |
|---|---:|---:|---:|---:|---|
| `exact_mpn` | 5.752 | 6.328 | **0.003** | **0.004** | `SCAN parts` → `SEARCH USING INDEX idx_parts_mpn` |
| `prefix_mpn` (`LIKE`) | 5.988 | 8.071 | **3.859** | **3.961** | `SCAN parts` → `COVERING INDEX idx_parts_mpn` |
| `supplier_by_cluster` | 0.011 | 0.013 | **0.010** | **0.013** | `SCAN suppliers` → `SEARCH idx_suppliers_cluster_ver` |
| `movements_by_part` | 3.451 | 3.914 | **0.004** | **0.005** | Eliminated `SCAN` + `TEMP B-TREE FOR ORDER BY` |
| `rfqs_by_buyer_state` | 0.095 | 0.102 | **0.014** | **0.021** | `SCAN rfqs` → `SEARCH idx_rfqs_buyer_state` |

## 2. Live FastAPI HTTP Baseline (`http://127.0.0.1:8000`, 20 req/endpoint)
Measured in Prompt 13 (`PERFORMANCE_TEST_REPORT.md`):
- All 8 tested enterprise endpoints returned **`0` errors**.
- Steady-state p50 latency: **`3.80 ms – 12.81 ms`**.
- Throughput: **`37.8 – 185.8 RPS`**.

## 3. Frontend Bundle Baseline (`vite v6.4.6`)
- Main app chunk: **`476.06 kB`** (`115.70 kB` gzip) — down from `1,700.61 kB` pre-split.
- Lazy `EnterpriseHubView` chunk: **`22.34 kB`** (`6.18 kB` gzip).
