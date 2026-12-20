# PartBridge.io — Enterprise Vendor & Spend Intelligence

> Implemented in `backend/spend_intelligence.py` and exposed under `/api/spend/*`.

## 1. Reconciled Spend Analytics (`GET /api/spend/intelligence`)
- Aggregates strictly from persisted `offers`, `requests`, and `vendor_contracts`.
- Breaks down spend by **supplier**, **category**, **site/cluster**, and **contract vs. non-contract (maverick)**.
- Verifies exact reconciliation (`contract_spend + maverick_spend == total_spend`).
- Computes **Herfindahl-Hirschman Index (HHI)** (`0..10,000`): `<1500` diversified, `1500–2499` moderate, `>=2500` high concentration.

## 2. Supplier Consolidation (`GET /api/spend/consolidation`)
- Identifies categories served by `>= 2` suppliers with price spreads for procurement review (`requires_human_review: true`).

## 3. Contract-Aware Sourcing (`POST /api/spend/contracts`, `GET /api/spend/contract-variance`)
- Persists `vendor_contracts` and `vendor_contract_items` with validity dates, MOQ, and negotiated unit prices.
- Flags quoted prices exceeding contract rates (`over_contract_price`) or purchases without an active contract (`maverick_spend: true`).

## 4. Explainable Vendor Risk Monitoring (`GET /api/spend/vendor-risks`)
- Rule-based indicators only (unverified status, missing GSTIN, contracts expiring within 30 days) — no arbitrary black-box AI risk labels.
