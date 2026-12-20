# PartBridge.io — Implementation Dependency Map

Strict execution order respecting data, security, and runtime dependencies.

```
[P0 Security & Migrations]
  ├── Fail-fast JWT secret check (when PARTBRIDGE_ENFORCE_AUTH=true)
  ├── Global RBAC + Tenant Isolation dependency across all 105 endpoints
  ├── Issue refresh tokens on /api/auth/login & /api/auth/register
  └── Alembic migrations + missing SQLite/Postgres secondary indexes
           │
           ▼
[P1 Core Competitive & Reliability]
  ├── Immutable stock_movements consumption ledger ──► Feeds Croston/SBA/TSB backtests
  ├── assets & purchase_orders / goods_receipts tables ──► UpKeep work orders + Ariba 3-way match
  ├── Background Outbox Worker (asyncio / Celery+Redis) ──► Reliable webhooks, email, WhatsApp
  ├── Wire enterprise APIs into React UI (Optimization, Forecasting, Outbox, Sessions)
  ├── API versioning (/api/v1/* aliases preserving /api/*)
  └── CI upgrades: pytest (all 7 suites) + Postgres 16 RLS service + Playwright E2E + k6
           │
           ▼
[P2 Advanced Intelligence & Ecosystem]
  ├── Live PostgreSQL pg_trgm + tsvector + pgvector HNSW (<30 ms @ 100k+ SKUs)
  ├── ERP / Accounting connectors (TallyPrime, Zoho Books, SAP OData, NetSuite)
  ├── Live GSTIN verification & PDF Purchase Order generation
  ├── TOTP MFA & OIDC/SAML Enterprise SSO
  └── Split industrial_routes.py & main.py into domain routers + incremental TypeScript
           │
           ▼
[P3 Optimization & Scale]
  ├── Redis distributed rate limiting + query caching
  ├── Prometheus /metrics + OpenTelemetry tracing + Sentry
  ├── LightGBM / XGBoost learning-to-rank once labeled click/RFQ logs accumulate
  ├── OR-Tools MILP solver for multi-plant sourcing allocation
  └── OWASP ZAP DAST baseline + automated backup/restore drill
```

## Prioritized Action Summary
- **P0 (Critical Blockers):** Route-level RBAC/tenant enforcement on all 105 endpoints; fail-fast JWT secret guard in prod; Alembic versioned migrations.
- **P1 (Core Competitive Capabilities):** Login refresh-token issuance; secondary DB indexes; `stock_movements` & `assets`/`PO`/`GRN` tables; background outbox worker; UI wiring for forecasting/EOQ/optimizer/outbox; CI `pytest` + Postgres RLS + Playwright E2E + k6.
- **P2 (Advanced Intelligence & Integrations):** Postgres GIN/HNSW 100k-SKU search; ERP connectors (Tally/Zoho/SAP/NetSuite); GSTIN + PDF PO; MFA/SSO; domain router split + incremental TypeScript.
- **P3 (Optimization & Scale):** Redis rate limit/cache; Prometheus/Sentry/OTel; LightGBM LTR; OR-Tools MILP; OWASP ZAP + automated backups.
