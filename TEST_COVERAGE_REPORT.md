# PartBridge.io — Test Coverage Report (`TEST_COVERAGE_REPORT.md`)

> Directly executed on **2026-12-20** against `HEAD` (`93eef05` + Prompt 13).

## Executed Backend Test Suites — **14 / 14 PASS**

| # | Suite | Result | Primary Coverage |
|---:|---|---|---|
| 1 | `test_partbridge.py` | **7/7 PASS** | PBKDF2/JWT, prompt-injection redaction, cosine search, OCR draft, Section 16.1 benchmark, adapters, RBAC toggle |
| 2 | `test_industrial_routes.py` | **4/4 PASS** | Features 54–84 read & mutating routes on isolated temp DB |
| 3 | `test_enterprise_algorithms.py` | **5/5 PASS** | BM25+Trigram+RRF, Croston/SBA/TSB, EOQ/ROP, supplier optimizer, auth refresh rotation, outbox |
| 4 | `test_data_modernization.py` | **4/4 PASS** | Idempotent schema upgrade + indexes, negative-stock guard, PO idempotency, CSV import preview/commit |
| 5 | `test_security_hardening.py` | **5/5 PASS** | 11 attack vectors (cross-tenant, privilege escalation, refresh reuse, logout-all, throttling, uploads, SSRF) |
| 6 | `test_industrial_search.py` | **5/5 PASS** | Safe MPN normalization, fuzzy distance, 5-class compatibility, suffix-safe dedup, feedback store + benchmark (`Recall@10: 1.0`, `MRR: 1.0`, `p95: 1.154 ms`) |
| 7 | `test_supplier_intelligence.py` | **4/4 PASS** | Bayesian smoothing, confidence separation, auditable dedup, hard eligibility gates, feedback persistence |
| 8 | `test_procurement_engine.py` | **4/4 PASS** | 16-state machine, optimistic concurrency, TLC/FX guard, expiry/ineligible disqualification, SoD approvals |
| 9 | `test_maintenance_engine.py` | **PASS** | Asset hierarchy, approved BOM, emergency WO, shortage → RFQ, completion, MTBF/MTTR |
| 10 | `test_inventory_intelligence.py` | **4/4 PASS** | ABC-XYZ, rolling-origin backtesting, joint LT+demand ROP/SS, budget knapsack, transfers |
| 11 | `test_spend_intelligence.py` | **2/2 PASS** | HHI concentration, consolidation review, contracts/variance, spend reconciliation |
| 12 | `test_multimodal_ai.py` | **3/3 PASS** | Provenance extraction, zero fabrication, injection defense, tool allowlist, RBAC, HITL proposal gate, eval metrics |
| 13 | `test_erp_gateway.py` | **3/3 PASS** | SAP/Zoho/Tally/NetSuite mappers, idempotent sync, outbox, conflict halt, 3-way reconciliation |
| 14 | `test_failure_recovery.py` | **5/5 PASS** | AI outage fallback, duplicate webhook/dead-letter, partial import isolation, negative-stock/ERP conflict, revoked token |

## Executed Frontend Test Suite — **17 / 17 PASS**
- `npm test` (`node --test tests/*.test.js`): **17/17 PASS** (`283.62 ms`)
- `npm run build` (`vite v6.4.6`): **PASS** (`13.09 s`)
