# PartBridge.io — ERP Connector Test Report (`CONNECTOR_TEST_REPORT.md`)

> Honest report distinguishing sandbox/mapping tests from live external production connectivity.

## Automated Test Suite (`backend/tests/test_erp_gateway.py`)
- `test_all_four_connector_mappings` — Verified SAP OData JSON, Zoho Books JSON, TallyPrime XML `<ENVELOPE>`, and Oracle NetSuite REST v1 payload generation.
- `test_idempotent_sync_conflict_detection_and_outbox` — Verified duplicate suppression, `outbox_events` enqueueing, and `conflict` halt on financial mismatch (`5000.0` vs `6500.0`).
- `test_three_way_reconciliation` — Verified `matched`, `discrepancy`, and `currency_mismatch` outcomes.

## Live Production Connectivity Status
All 4 connectors are currently **`sandbox_tested`** because external ERP/accounting tenant credentials (`SAP_*`, `ZOHO_*`, `TALLY_*`, `NETSUITE_*`) are not present in this environment. No fabricated production API calls are claimed.
