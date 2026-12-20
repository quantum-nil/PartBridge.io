# PartBridge.io — Security Controls & Verification

## Implemented Controls

| Control Area | Implementation | Status |
|---|---|---|
| **Password Hashing** | PBKDF2-HMAC-SHA256, 120,000 iterations, per-user 16-byte random salt, constant-time `hmac.compare_digest` (`backend/auth.py`) | VERIFIED |
| **Access Tokens (JWT)** | HS256 JWT with `iat`, `exp`, unique `jti`, and signature verification via `hmac.compare_digest` | VERIFIED |
| **Refresh Token Rotation & Revocation** | Persistent `auth_sessions` table supporting opaque/hashed refresh tokens, rotation on use, and explicit logout revocation | IMPLEMENTING |
| **RBAC Enforcement** | `require_roles` / `enforce_roles_if_enabled` gated by `PARTBRIDGE_ENFORCE_AUTH` env flag | VERIFIED |
| **Tenant Isolation** | `require_tenant_access` helper + PostgreSQL Row-Level Security (RLS) policies in `backend/postgres_schema.sql` keyed on `app.current_org_id` | IMPLEMENTING |
| **HTTP Security Headers** | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, `Content-Security-Policy` + `X-Request-ID` | IMPLEMENTING |
| **AI / Untrusted Input Safety** | Prompt-injection marker redaction, length capping, Pydantic schema validation, human-in-the-loop QA before publishing OCR/AI drafts | VERIFIED |
| **Webhook Integrity** | HMAC signature verification in `backend/integrations.py` | VERIFIED |
| **Secrets Discipline** | `.env` loaded via stdlib `config.py`; `.env`, `*.db`, `backend/uploads/` excluded by `.gitignore`; readiness API never returns raw secrets | VERIFIED |
| **Audit Logging** | `audit_events` table records mutations across inventory, requests, offers, tasks, auth sessions, and notifications | VERIFIED |

## Open Security Hardening Items
- **Production JWT Secret:** Must set strong `PARTBRIDGE_JWT_SECRET` (≥32 bytes) and `PARTBRIDGE_ENFORCE_AUTH=true` in production.
- **MFA & Enterprise SSO:** TOTP MFA and OIDC/SAML SSO require IdP configuration and UI enrollment flows.
- **Distributed Rate Limiting:** Wire Redis (`REDIS_URL`) for multi-replica rate limiting beyond in-memory local windows.
- **Automated DAST:** Add OWASP ZAP baseline scan in CI against a staging container.
