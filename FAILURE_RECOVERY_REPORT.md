# PartBridge.io — Failure Recovery Report (`FAILURE_RECOVERY_REPORT.md`)

> Directly verified via `backend/tests/test_failure_recovery.py` (**5/5 PASS**) on isolated temporary databases.

| Failure Scenario | Expected Recovery Behavior | Verified Result |
|---|---|---|
| **AI provider outage / missing key** | Fallback to deterministic extractor with explicit `fallback_reason` | **PASS** (`engine_used: 'deterministic_fallback'`) |
| **Duplicate webhook / outbox event** | Suppress duplicate via unique `idempotency_key` | **PASS** (single event ID returned) |
| **Repeated downstream failures (5x)** | Transition event to `dead_letter` without crashing | **PASS** (`status: 'dead_letter'`, `attempts: 5`) |
| **Partially invalid CSV catalog import** | Commit valid rows, isolate invalid rows with traceable error count | **PASS** (`2` imported, `1` error traced) |
| **Excessive stock issue (negative stock)** | Reject transactionally, leave original quantity untouched | **PASS** (`after_qty == orig_qty`) |
| **ERP financial total mismatch** | Halt with `status: 'conflict'` and `requires_human_review: true` | **PASS** |
| **Revoked/expired refresh token** | Return HTTP `401` | **PASS** |
