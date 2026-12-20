# PartBridge.io — Test Strategy (`TEST_STRATEGY.md`)

## Testing Pyramid & Release Gates
1. **Unit & Algorithm Tests (`backend/tests/`, `frontend/tests/`):** Pure business logic, search ranking, compatibility, Bayesian scoring, forecasting, ABC-XYZ, TLC, SoD approvals, ERP mappers, and UI utilities.
2. **Isolated Temp-DB Integration Tests:** Every mutating suite copies `backend/partbridge.db` to a `TemporaryDirectory()` so live data is never polluted.
3. **Security Hardening Suite (`test_security_hardening.py`):** Verifies cross-tenant isolation, RBAC denials, refresh reuse wipe, logout-all, login throttling, malicious uploads, and SSRF URL blocks.
4. **Failure-Recovery Suite (`test_failure_recovery.py`):** Verifies AI outage fallback, duplicate webhook idempotency, dead-letter exhaustion, partial import isolation, negative stock prevention, ERP conflict halt, and revoked credential rejection.
5. **Load & Latency Tests (`tests/load/partbridge_k6.js` + live HTTP runner):** Measures p50/p95/p99 latency, throughput (RPS), and error rate.
6. **Release Gate Policy (`.github/workflows/ci.yml`):** Blocks merges on any failure across backend suites, frontend `npm test`, or `npm run build`.

## Honest Not-Yet-Executed Layers
- **Playwright Browser E2E:** Not installed/configured in CI yet.
- **Live PostgreSQL RLS Container Tests:** Require a running `postgres:16` service container applying `backend/postgres_schema.sql`.
- **k6 Distributed Load Run:** Script committed at `tests/load/partbridge_k6.js`; requires `k6` CLI in CI/staging.
