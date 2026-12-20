# PartBridge.io — Enterprise Procurement Engine Architecture

> Implemented in `backend/procurement_engine.py` and exposed under `/api/procurement/*`.

## 1. RFQ Lifecycle State Machine
```
DRAFT → SUBMITTED → SUPPLIER_DISCOVERY → INVITATIONS_SENT → QUOTATIONS_RECEIVED
      → EVALUATION → APPROVAL → PURCHASE_ORDER → DELIVERY → GOODS_RECEIPT → COMPLETED
```
Additional states: `CANCELLED`, `REJECTED`, `EXPIRED`, `DISPUTE`, `ON_HOLD`.
Every transition is strictly validated server-side against `ALLOWED_TRANSITIONS`, protected by optimistic concurrency (`version`), and emits an idempotent transactional outbox event (`outbox_events`).

## 2. Total Landed Cost (TLC)
$$\text{Taxable Base} = (\text{Unit Price} \times \text{Qty}) + \text{Freight} + \text{Handling}$$
$$\text{TLC} = (\text{Taxable Base} + \text{Tax Amount} + \text{Other Costs}) \times \text{FX Rate}$$
- Prevents double-counting taxes.
- Rejects mixed currencies unless explicit `exchange_rate > 0` and `fx_source` provenance are supplied.

## 3. Hard-Gated Multi-Criteria Quotation Ranking
Disqualifies quotations failing `technical_eligible`, `compliance_eligible`, or `valid_until` expiry **before** computing weighted utility (`55%` TLC, `30%` Lead Time, `15%` Warranty). A low price can never offset a technical or compliance failure.

## 4. Multi-Level Approvals & Segregation of Duties (SoD)
- `< ₹50,000`: L1 (`procurement_manager`)
- `₹50,000 – ₹250,000`: L1 (`procurement_manager`) + L2 (`org_admin`)
- `> ₹250,000`: L1 + L2 + L3 (`platform_super_admin`)
- Requester (`requested_by`) is strictly blocked from approving their own RFQ.
- Rejections require an explicit non-empty `reason`.
