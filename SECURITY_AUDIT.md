# PartBridge.io — Security Audit

> Grounded directly in `backend/auth.py`, `backend/main.py`, `backend/config.py`, `backend/ai_services.py`, `backend/integrations.py`, and `backend/postgres_schema.sql`.

## 1. Verified Strengths
- **Password Storage:** PBKDF2-HMAC-SHA256 (`120,000` iterations, random 16-byte salt, constant-time `hmac.compare_digest`).
- **JWT Structure:** HS256 with `iat`, `exp`, unique `jti`, constant-time signature check.
- **Refresh Rotation & Reuse Detection:** `auth_sessions` persists SHA-256 hashed refresh tokens; reusing a revoked token terminates all active sessions for that user.
- **HTTP Security Headers Live:** `Strict-Transport-Security`, `Content-Security-Policy`, `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Request-ID`.
- **AI Prompt-Injection Hardening:** Control-char stripping, injection marker redaction, Pydantic output schema validation, human-in-the-loop QA before publishing AI/OCR drafts.
- **Secrets Discipline:** `.env` loaded via stdlib `config.py`; `.env`, `*.db`, `backend/uploads/` excluded by `.gitignore`; readiness API exposes only boolean/provider status (zero raw keys).
- **Webhook Integrity:** HMAC verification in `backend/integrations.py`.

## 2. Security Gaps & Remediation Priority

| Severity | Finding | Location | Remediation |
|---|---|---|---|
| **P0 (Critical)** | **Sparse route-level authorization:** Only 8 explicit auth-check calls across 105 endpoints (`0` in `industrial_routes.py`). | `industrial_routes.py`, `main.py`, `enterprise_routes.py` | Add FastAPI router-level `Depends` / per-route RBAC + `require_tenant_access()` guard for all mutating & tenant-scoped endpoints when `PARTBRIDGE_ENFORCE_AUTH=true`. |
| **P0 (Critical)** | **Default JWT secret fallback:** `PARTBRIDGE_JWT_SECRET` defaults to a static dev string if unset. | `backend/auth.py:18` | Refuse startup (raise `RuntimeError`) when `PARTBRIDGE_ENFORCE_AUTH=true` and `not is_jwt_secret_safe()`. |
| **P1 (High)** | **Auth sessions not yet wired into `/api/auth/login`:** Refresh endpoints (`/api/auth/refresh`, `/api/auth/logout`, `/api/auth/sessions`) exist, while `/api/auth/login` only returns an access token. | `backend/enterprise_routes.py` | Update login/register responses to also issue a `refresh_token` from `issue_refresh_session()`. |
| **P1 (High)** | **SQLite has no Row-Level Security (RLS):** RLS policies exist in `postgres_schema.sql`, not enforced on local SQLite dev DB. | `backend/database.py` | Run integration tests against live PostgreSQL verifying `app.current_org_id` RLS isolation. |
| **P1 (High)** | **In-memory rate limiting:** `_rate_buckets` in `main.py` resets per process and isn't shared across replicas. | `backend/main.py` | Add Redis-backed sliding-window limiter when `REDIS_URL` is configured. |
| **P2 (Medium)** | **No MFA (TOTP) or Enterprise SSO (OIDC/SAML):** Single-factor password login only. | `backend/auth.py` | Add optional TOTP enrollment/verification + OIDC provider adapter. |
| **P2 (Medium)** | **No automated SAST/DAST in CI:** No `bandit`/`ruff`/OWASP ZAP jobs in `.github/workflows/ci.yml`. | `.github/workflows/ci.yml` | Add `ruff`, `pip-audit`, `npm audit`, and staging OWASP ZAP baseline scan. |
