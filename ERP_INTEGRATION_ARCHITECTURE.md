# PartBridge.io — ERP & Accounting Integration Architecture

> Implemented in `backend/erp_gateway.py` and exposed under `/api/erp/*`.

## 1. Canonical Integration Model
Core procurement logic stays ERP-agnostic. Each adapter maps canonical PartBridge records (`supplier`, `item`, `purchase_order`) into the target ERP's documented schema:

| Connector | Provider ID | Format / Interface | Status Label | Required Env Keys |
|---|---|---|---|---|
| **SAP S/4HANA** | `sap_odata` | OData JSON (`BusinessPartner`, `Product`, `PurchaseOrder`) | **Sandbox-tested** | `SAP_ODATA_BASE_URL`, `SAP_CLIENT_ID`, `SAP_CLIENT_SECRET` |
| **Zoho Books** | `zoho_books` | REST v3 JSON (`contacts`, `items`, `purchaseorders`) | **Sandbox-tested** | `ZOHO_ACCESS_TOKEN`, `ZOHO_ORG_ID` |
| **TallyPrime** | `tally_prime` | XML `<ENVELOPE>` (`LEDGER`, `STOCKITEM`, `VOUCHER`) | **Sandbox-tested** | `TALLY_HTTP_URL`, `TALLY_COMPANY_NAME` |
| **Oracle NetSuite** | `netsuite` | SuiteTalk REST v1 JSON (`entityId`, `itemId`, `tranId`) | **Sandbox-tested** | `NETSUITE_ACCOUNT_ID`, `NETSUITE_CLIENT_ID`, `NETSUITE_TOKEN_ID` |

## 2. Reliability & Conflict Safety
- **Idempotency:** Every sync persists an `idempotency_key` in `erp_sync_logs` preventing duplicate ERP exports.
- **Transactional Outbox:** Successful syncs enqueue `erp.<provider>.<entity>.sync` into `outbox_events`.
- **Conflict Detection:** Differing canonical vs. external financial totals halt with `status: "conflict"` and `requires_human_review: true` (never silently overwrites).
- **3-Way Reconciliation (`POST /api/erp/reconcile`):** Validates PO vs. GRN vs. Invoice amounts and currency parity.
- **Secrets Safety:** Credentials are never returned by any API endpoint.
