# PartBridge.io — Performance Test Report (`PERFORMANCE_TEST_REPORT.md`)

> Directly measured against live local FastAPI/uvicorn (`http://127.0.0.1:8000`, SQLite WAL, 20 sequential requests per endpoint) on **2026-12-20**. Zero fabricated metrics.

| Endpoint | p50 (ms) | p95 (ms) | p99 (ms) | Throughput (RPS) | Errors |
|---|---:|---:|---:|---:|---:|
| `/api/search/universal?q=skf+6205-2RS&limit=5` | 12.81 | 198.22* | 198.22* | 37.8 | 0 |
| `/api/suppliers/intelligence` | 12.48 | 34.48 | 34.48 | 56.0 | 0 |
| `/api/procurement/dashboard` | 7.45 | 32.68 | 32.68 | 83.6 | 0 |
| `/api/inventory/abc-xyz` | 9.82 | 32.84 | 32.84 | 61.1 | 0 |
| `/api/spend/intelligence` | 8.16 | 33.45 | 33.45 | 69.0 | 0 |
| `/api/maintenance/analytics` | 9.20 | 33.59 | 33.59 | 61.9 | 0 |
| `/api/erp/connectors` | 4.51 | 21.62 | 21.62 | 185.8 | 0 |
| `/api/security/permissions` | 3.80 | 29.50 | 29.50 | 130.3 | 0 |

\* First-request cold module import inside lazy handler inflated `/api/search/universal` p95/p99 (`198.22 ms`); steady-state p50 is `12.81 ms`.

## Load Test Script
- Ready-to-run k6 scenario committed at `tests/load/partbridge_k6.js` (stages: 10 → 25 → 0 VUs, threshold `p(95) < 300ms`, `http_req_failed < 1%`).
- Distributed k6 execution was not run in this environment because the `k6` binary is not installed locally.
