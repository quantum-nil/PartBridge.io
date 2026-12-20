# PartBridge.io — Production Deployment Architecture (`DEPLOYMENT_ARCHITECTURE.md`)

## Container Topology (`docker-compose.prod.yml`)
- **Frontend (`frontend/Dockerfile`):** Multi-stage Node 22 build → `nginxinc/nginx-unprivileged:1.27-alpine` (non-root, port `8080`, security headers + `/api/` reverse proxy to `backend:8000`, `HEALTHCHECK`).
- **Backend (`backend/Dockerfile`):** `python:3.12-slim` running as dedicated non-root user `partbridge`, port `8000`, `HEALTHCHECK` polling `/api/health/live`.
- **Database:** `postgres:16-alpine` initialized with `backend/postgres_schema.sql` (`pg_trgm`, `tsvector`, `FORCE ROW LEVEL SECURITY`), `pg_isready` healthcheck.
- **Cache / Queue:** `redis:7-alpine` with AOF persistence and `redis-cli ping` healthcheck.

## Environment Separation
| Env | Database | Auth Enforcement | Secrets Source |
|---|---|---|---|
| Local Dev | SQLite WAL (`partbridge.db`) | Optional toggle | Local `.env` (gitignored) |
| Testing / CI | Isolated temp SQLite copy | Forced strict in security tests | GitHub Actions secrets |
| Staging | Managed PostgreSQL 16 | `PARTBRIDGE_ENFORCE_AUTH=true` | Cloud secret manager |
| Production | Managed PostgreSQL 16 + Redis | `PARTBRIDGE_ENFORCE_AUTH=true` + custom `>=32`-char JWT secret | Cloud secret manager |

## Rollback Procedure
1. Revert traffic / container tag to previous immutable image digest.
2. If an Alembic migration was applied, execute `alembic downgrade -1` (verified reversible in `0001_enterprise_canonical.py`).
3. Verify `/api/health/ready` and `/metrics` before closing incident.

## Honest Infrastructure Note
Docker daemon builds, managed cloud staging deployment, TLS certificate provisioning, and automated `pg_dump` cron schedules require an external container/cloud host.
