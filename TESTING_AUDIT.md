# PartBridge.io — Testing & QA Audit

## 1. Existing Automated Test Coverage (Verified Green)

| Suite | Type | Runner | Status | Coverage Focus |
|---|---|---|---|---|
| `backend/tests/test_partbridge.py` | Backend integration | `python` / CI | **7/7 PASS** | PBKDF2/JWT, prompt-injection redaction, cosine similarity, OCR draft, Section 16.1 benchmark, env readiness, RBAC toggle |
| `backend/tests/test_industrial_routes.py` | Backend unit (temp DB) | `python` / CI | **4/4 PASS** | Features 54–84 read & mutating routes on isolated temp SQLite copy |
| `backend/tests/test_enterprise_algorithms.py` | Backend unit (temp DB) | `python` / CI | **5/5 PASS** | BM25+Trigram+RRF, Croston/SBA/TSB, EOQ/ROP/VED, Supplier allocation optimizer, Auth refresh rotation/reuse/revocation + tenant guard, Outbox idempotency/dead-letter |
| `backend/tests/test_gemini.py` | Backend unit (mocked) | `unittest` | **3/3 PASS** | Gemini client JSON parsing & HTTP request construction |
| `backend/tests/test_database_storage.py` | Backend pytest | `pytest` | Present | Not yet executed in CI (`ci.yml`) |
| `backend/tests/test_gemini_errors.py` | Backend pytest | `pytest` | Present | Not yet executed in CI (`ci.yml`) |
| `backend/tests/test_request_reviews.py` | Backend pytest | `pytest` | Present | Not yet executed in CI (`ci.yml`) |
| `frontend/tests/*.test.js` (7 files) | Frontend unit | `node --test` / CI | **17/17 PASS** | BOM math, demo isolation, vision grouping, maintenance intervals, nameplate extraction, quote comparison, request draft |

## 2. Measured Performance Baseline (Honest, Unfabricated)
- **Live catalog hybrid search (`GET /api/search/hybrid?q=deep+6205`):** **`1.19 ms`** (`200 OK`)
- **Synthetic hybrid search (`hybrid_bm25_trigram_rrf_v1`, pure Python, unindexed):**
  - `n = 1,000` docs: **`19.68 ms`** (`262` hits)
  - `n = 10,000` docs: **`194.99 ms`** (`2,594` hits)
- **Vite production build:** Main chunk `455.19 kB` (`109.44 kB` gzip), build time `~8.1 s`

## 3. Testing Gaps
1. **Unrun CI Tests (P1):** Install `pytest` in `.github/workflows/ci.yml` so `test_database_storage.py`, `test_gemini_errors.py`, and `test_request_reviews.py` run automatically on every PR.
2. **No Browser E2E Suite (P1):** Add Playwright E2E tests covering Login → `Ctrl+K` Smart Search → Request Creation → Matching → Offer Comparison → Task Auto-Creation.
3. **No Load / Concurrency Benchmark (P1):** Add `k6` script testing concurrent RFQs, reservations, and hybrid search at target RPS.
4. **No Live PostgreSQL RLS Test Job (P1):** Add a GitHub Actions `postgres:16` service container applying `postgres_schema.sql` and verifying RLS tenant isolation.
5. **No Lint / Typecheck Gate (P2):** Add `ruff` (backend) and ESLint / TypeScript check (frontend) to CI.
