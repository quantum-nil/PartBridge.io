# PartBridge.io — Automated Test & Build Results

All tests ran against **isolated temporary SQLite databases** — **no production data was modified**.

## 1. Backend Pytest Suite
- **Command:** `python -m pytest backend/tests -v --tb=short`
- **Exit Code:** `0`
- **Result:** **71 passed, 0 failed, 18 third-party warnings** (`2.64s`)
- **Platform:** Windows, Python `3.14.7`, pytest `9.2.0`
- **Suites covered:**
  - `test_buyer_workflow_p0.py` (2 tests): release SHA health endpoint, invalid org rejection (`400`), `org-buyer-2` persistence, match → enquiry → quote → accept → admin visibility & audit
  - `test_matching_rigor.py` (7 tests): exact match, missing specs downgrade, conflicting dimensions blocked, manufacturer mismatch, refurbished/aftermarket vs OEM, partial & zero stock, stale inventory
  - `test_vision_eval_fixtures.py` (1 test, 5 labeled OCR cases)
  - `test_gemini.py` & `test_gemini_errors.py` (7 tests: 404, 429 quota, 503 unavailable, missing key, JSON parse, local fallback)
  - `test_data_modernization.py` (4), `test_database_storage.py` (2), `test_enterprise_algorithms.py` (5), `test_erp_gateway.py` (3), `test_industrial_routes.py` (4), `test_industrial_search.py` (5), `test_inventory_intelligence.py` (4), `test_maintenance_engine.py` (1), `test_multimodal_ai.py` (3), `test_partbridge.py` (7), `test_procurement_engine.py` (4), `test_request_reviews.py` (1), `test_security_hardening.py` (5), `test_spend_intelligence.py` (2), `test_supplier_intelligence.py` (4)

## 2. Python Syntax Check
- **Command:** `python -m py_compile` across all `50` tracked `.py` files
- **Exit Code:** `0`
- **Result:** **50 compiled, 0 syntax errors**

## 3. Frontend Unit Tests
- **Command:** `cd frontend && npm test` (`node --test tests/*.test.js`)
- **Exit Code:** `0`
- **Result:** **17 passed, 0 failed, 0 skipped** (`245.8 ms`)
- **Covered:** BOM aggregation & validation, demo workspace isolation, local vision grouping without invented quantities, service intervals, nameplate OCR drafting, quote grouping/sorting, assistant request drafts.

## 4. Frontend Production Build
- **Command:** `cd frontend && npm run build`
- **Exit Code:** `0`
- **Result:** **Passed** (`2152` modules transformed in `12.15s`)
- **Notable outputs:**
  - `dist/assets/index-*.js`: `472.28 kB` (gzip `114.54 kB`)
  - `dist/assets/three-vendor-*.js`: `580.10 kB` (gzip `145.92 kB`)
  - `dist/assets/charts-vendor-*.js`: `405.03 kB` (gzip `109.10 kB`)
  - `dist/assets/ort-wasm-simd-threaded.jsep-*.wasm`: `21,596.02 kB` (gzip `5,087.10 kB`) — *see AUD-004*

## 5. Sourcing Latency Benchmark (Automated, In-Process)
- **Command:** `python backend/tests/benchmark_sourcing.py`
- **Exit Code:** `0`
- **Dataset:** `16` seeded listings, `50` iterations on isolated temp SQLite DB
- **Measured:** Median **`1.08 ms`**, Mean **`1.18 ms`**, Min **`0.88 ms`**, Max **`2.90 ms`**
- **Limitation:** Measures local algorithmic parse + 7-stage matching only; does **not** include network RTT, browser rendering, or human supplier response time.

## 6. Checks Not Run / Blocked
- **Live Render/Neon deployment probe:** Not run from this local audit session.
- **Real labeled industrial photo CNN evaluation:** No labeled photo dataset in repo (`AUD-001`).
- **Lint / TypeScript check:** No ESLint or `tsc` script configured in `frontend/package.json`.
- **Manual projector / browser zoom QA:** Not executed interactively inside a headless browser in this audit pass.
