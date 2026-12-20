# PartBridge.io — Security Implementation (`SECURITY_IMPLEMENTATION.md`)

> Verified against OWASP ASVS areas; honest distinction between implemented controls and infrastructure-gated controls.

## 1. Implemented & Verified Controls

| Control Area | Implementation | Verified By |
|---|---|---|
| **Multi-Tenant Isolation (Service Layer)** | `require_org_scope()` in `backend/security_rbac.py` preventing cross-tenant RFQ/quote/resource access | `test_cross_tenant_rfq_and_supplier_quote_isolation` |
| **Multi-Tenant Isolation (PostgreSQL RLS)** | `ENABLE ROW LEVEL SECURITY` + **`FORCE ROW LEVEL SECURITY`** on `requests`, `inventory_listings`, `offers`, `stock_movements`, `purchase_orders`, `assets` (`backend/postgres_schema.sql`) | Schema audit (live Postgres execution pending) |
| **Granular 10-Role RBAC** | 10 enterprise roles + 3 legacy aliases, 13 permissions (`backend/security_rbac.py`, `GET /api/security/permissions`) | `test_rbac_po_approval_escalation_inventory_and_export` |
| **Authentication & Session Security** | PBKDF2-SHA256 (120k), HS256 JWT w/ `jti`, SHA-256 hashed refresh tokens, rotation, reuse termination, `POST /api/auth/logout-all` | `test_refresh_reuse_and_logout_all_devices` |
| **Brute-Force Protection** | Sliding-window `check_login_throttle()` (`429 Too Many Requests`) + global API rate-limit middleware | `test_login_throttling` |
| **SSRF Protection** | `validate_outbound_url()` blocks loopback, private RFC1918, link-local, metadata hosts, and non-HTTP schemes | `test_malicious_uploads_and_ssrf_guards` |
| **Malicious Upload Guard** | `validate_upload_safety()` enforces extension allowlist, path traversal rejection, MIME allowlist, size cap (10 MB), PNG/PDF magic bytes | `test_malicious_uploads_and_ssrf_guards` |
| **Security Headers** | HSTS, CSP, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-Request-ID` | Live HTTP verified |
| **Production Secret Guard** | `assert_production_security()` called inside FastAPI `lifespan` in `backend/main.py` — refuses startup if `PARTBRIDGE_ENFORCE_AUTH=true` with default or `<32`-char secret | `test_startup_guard_blocks_unsafe_secrets` |
| **Global Per-Route Auth & RBAC Middleware** | `backend/auth_middleware.py` wired into `main.py` middleware enforcing Bearer JWT + permission mapping across all routes (`main.py`, `enterprise_routes.py`, `industrial_routes.py`) when `PARTBRIDGE_ENFORCE_AUTH=true` | `test_global_auth_guard.py` (**5/5 PASS**) |
| **Machine-Readable Test Matrix** | `authorization_test_matrix.json` documenting role × permission expectations | Repo root |

## 2. Honest Open Items (Not Claimed Complete)
- **Live PostgreSQL RLS verification:** Requires a running PostgreSQL instance executing `postgres_schema.sql` with non-superuser role tests.
- **MFA (TOTP) & Enterprise SSO (OIDC/SAML):** Not yet wired to an identity provider.
- **Global Per-Route Auth Rollout:** `industrial_routes.py` & `main.py` legacy endpoints remain accessible when `PARTBRIDGE_ENFORCE_AUTH` is unset (dev/demo mode). Production deployments **must** set `PARTBRIDGE_ENFORCE_AUTH=true` and a strong `PARTBRIDGE_JWT_SECRET` (≥32 chars).
- **OWASP ZAP DAST & Dependency Audit:** Not yet executed in a live staging pipeline.
