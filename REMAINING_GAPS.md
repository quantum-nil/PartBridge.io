# PartBridge.io — Remaining Gaps (`REMAINING_GAPS.md`)

Prioritized exact actions required to advance from **`81.75 / 100` (B — MVP/Pilot Ready)** to **`95+ / 100` (D — Enterprise Production-Ready)**:

## P0 (Required for Enterprise Security & Production Gate)
1. **Default-on Auth & Per-Route RBAC:** Set `PARTBRIDGE_ENFORCE_AUTH=true` in staging/prod, call `assert_production_security()` on FastAPI startup, and attach uniform `require_permission()` / `require_org_scope()` dependencies across all 160 routes.
2. **Live PostgreSQL 16 + Alembic + RLS Verification:** Run `postgres_schema.sql` and `alembic upgrade head` against a live `postgres:16` CI service container; test `FORCE ROW LEVEL SECURITY` using a non-owner role.
3. **One Live Bidirectional ERP Connector:** Configure real sandbox/tenant credentials (e.g., Zoho Books OAuth 2.0 or TallyPrime HTTP endpoint) and verify round-trip supplier, item, PO, and invoice sync.

## P1 (Required for Reliability, QA & UX Excellence)
4. **Playwright E2E Suite in CI:** Automate Buyer, Supplier, Inventory, Maintenance, and Admin browser journeys against live backend + frontend.
5. **Distributed `k6` Load Test:** Execute `tests/load/partbridge_k6.js` at 50 / 100 / 250 VUs against staging PostgreSQL.
6. **MFA (TOTP) & Enterprise SSO (OIDC/SAML):** Add enrollment, challenge, and IdP callback flows.
7. **Continuous Background Outbox Worker:** Run a dedicated Celery/ARQ/asyncio dispatcher process draining `outbox_events` with Redis backing.

## P2 (Architecture & Scale Polish)
8. **Incremental TypeScript & `CadViewer3D` Lazy Import:** Migrate frontend gradually to `.tsx` and remove static `CadViewer3D` imports so `three-vendor` leaves the initial route.
9. **Large Human-Labeled Search Corpus & `pgvector` HNSW:** Expand benchmark from 11 fixture queries to 500+ real industrial queries and deploy CLIP/text embeddings on Postgres.
10. **Production Observability Wiring:** Connect live Sentry DSN, OpenTelemetry OTLP exporter, Grafana dashboards, and automated `pip-audit` / `npm audit` / OWASP ZAP scans in CI.
