# PartBridge.io — Supplier Intelligence Architecture

> Implemented in `backend/supplier_intelligence.py` and exposed via `/api/suppliers/intelligence`, `/api/suppliers/duplicates`, `/api/suppliers/recommend/{request_id}`, `/api/suppliers/recommend/feedback`, `/api/suppliers/{org_id}/certifications`, and `/api/suppliers/{org_id}/verify-check`.

## 1. Bayesian-Smoothed Reliability Model
Separates **performance score** from **sample confidence** so a supplier with 1 transaction never unfairly outranks a supplier with 40 verified transactions:
- **Posterior Mean (Beta-Binomial smoothing):**
  $$\hat{p} = \frac{\alpha_0 \cdot \mu_0 + n \cdot p_{\text{obs}}}{\alpha_0 + n}$$
- **Confidence Metric:**
  $$C(n) = \frac{n}{n + k}, \quad k = 8$$
- **Composite Weighted Score:** Quality (`24%`), Delivery (`22%`), Responsiveness (`22%`), Compliance/Docs/Certs (`18%`), Price Competitiveness (`14%`).

## 2. Hard Eligibility Before Weighted Ranking
Every supplier is classified into one of four explicit states before scoring:
1. `verified`
2. `unverified_candidate`
3. `suspended` (always excluded from recommendations)
4. `ineligible` (always excluded from recommendations)

No unverified supplier is ever labeled as verified.

## 3. Auditable Duplicate Detection & Qualification
- Flags matching **GSTIN** or **normalized legal name** (`Pvt. Ltd.` / `Private Limited` / `LLP` stripped for comparison only).
- `auto_merged` is **always `false`** — human review is required before merging records.
- Persists `supplier_certifications` (with expiry tracking) and `supplier_verifications` (human review notes & audit trail).

## 4. Historical RFQ Recommendation Workflow
1. Compute category + MPN similarity against historical sourcing events (excluding the target RFQ to prevent leakage).
2. Score supplier outcome affinity from historical offers & active in-stock catalog matches.
3. Apply hard eligibility filters (`suspended`/`ineligible` excluded; optional `require_verified=true`).
4. Compute weighted multi-criteria score + Haversine distance (km) + human-readable `evidence` & `risk_flags`.
5. Record buyer feedback (`accepted` / `rejected` / `shortlisted`) into `supplier_recommendation_feedback` for periodic evaluation and future LightGBM/XGBoost training once labeled volume accumulates.
