# PartBridge.io — Complete Repository Audit

> Audit conducted directly from source code at `HEAD` (`b3c609a`, `main` branch).
> Zero application source files were modified during this audit.

## 1. Executive Summary
PartBridge.io is a **domain-oriented modular monolith** combining FastAPI (Python 3.12), dual SQLite WAL / PostgreSQL persistence, React 19 + Vite + Tailwind v4, hybrid lexical/trigram/RRF search, Gemini JSON/Vision AI with deterministic fallbacks, local ONNX/Tesseract vision, Three.js 3D CAD viewing, and intermittent-demand forecasting/EOQ optimization.

| Metric | Verified Value |
|---|---|
| Backend Python modules (`backend/*.py`) | **15** modules (`6,716` LOC) |
| Backend API endpoints | **105** routes (**97** unique paths) |
| Database tables (SQLite live) | **21** tables (**7** explicit secondary indexes) |
| Frontend top-level components | **19** `.jsx` components |
| Studio feature modules | **39** (`01Feature.jsx`–`39Feature.jsx`) |
| Frontend library modules | **15** (`src/lib/*`, incl. 5 demo/offline modules) |
| Backend test files | **7** (`test_partbridge.py`, `test_industrial_routes.py`, `test_enterprise_algorithms.py`, `test_database_storage.py`, `test_gemini.py`, `test_gemini_errors.py`, `test_request_reviews.py`) |
| Frontend test files | **7** (`17` passing assertions) |
| `TODO` / `FIXME` / `HACK` markers | **0** in backend & frontend JSX |
| Broad `except Exception` catches | **23** across 7 backend files (`0` bare `except:`) |

## 2. Backend Module Inventory

| Module | LOC | Endpoints | Role | Key Deficiency |
|---|---:|---:|---|---|
| `main.py` | 1,214 | 32 | App lifecycle, middleware, core CRUD, matching | Large monolithic file; only 2 auth-check calls |
| `enterprise_routes.py` | 992 | 36 | AI logs, Vision, attachments, billing, forecasts, notifications | Only 6 auth-check calls; `except Exception: 3` |
| `industrial_routes.py` | 1,515 | 37 | Features 54–85, hybrid search, auth sessions, forecasting, outbox | **0** auth-check calls; should be split by domain |
| `matching.py` | 590 | 0 | 7-stage matching, MPN normalization, Haversine | Local keyword-only fallback extraction |
| `seed.py` / `seed_enterprise.py` | 498 | 0 | Initial demo/seed records | Seeded IDs should be clearly separated from prod |
| `database.py` | 398 | 0 | SQLite WAL + PostgreSQL psycopg adapter | No Alembic migration runner |
| `hybrid_search.py` | 254 | 0 | Okapi BM25 + Trigram Jaccard + RRF | Pure Python scan; needs Postgres GIN/tsvector at >100k SKUs |
| `auth.py` | 243 | 0 | PBKDF2, HS256 JWT + `jti`, refresh rotation, tenant guard | No MFA/TOTP, no OIDC SSO, default dev secret fallback |
| `forecasting.py` | 216 | 0 | Croston, SBA, TSB, EOQ/ROP, supplier optimizer | Synthetic 12-period binning until real consumption history table exists |
| `ai_services.py` | 205 | 0 | Prompt-injection redaction, Pydantic LLM wrapper, OCR | No automated LLM evaluation harness |
| `integrations.py` | 196 | 0 | Email, Webhook, WhatsApp, Stripe/Razorpay | Env-gated; falls back to log simulation when unset |
| `config.py` | 118 | 0 | `.env` loader & secret-free readiness matrix | No strict Pydantic `BaseSettings` validation on startup |
| `outbox.py` | 112 | 0 | Transactional outbox + retry + dead-letter | No background worker daemon polling outbox continuously |
| `gemini_client.py` | 57 | 0 | Stdlib HTTPS client for Gemini JSON/Vision | No retry/backoff or circuit breaker on HTTP 429/503 |

## 3. Top Structural Deficiencies Found
1. **Unprotected Endpoints (P0):** `industrial_routes.py` has **0** auth/RBAC checks across 37 routes; `main.py` has **2** across 32 routes; `enterprise_routes.py` has **6** across 36 routes.
2. **Missing Database Migrations (P0):** Schema changes rely on `CREATE TABLE IF NOT EXISTS` rather than versioned **Alembic** migrations.
3. **Missing Secondary Indexes (P1):** Only **7** explicit indexes exist in SQLite across 21 tables (`requests.buyer_org_id`, `offers.supplier_org_id`, `inventory_listings.supplier_org_id`, `audit_events`, `industrial_tasks.due_date`, `notifications` unindexed).
4. **No Continuous Background Worker (P1):** `outbox.py` is implemented and tested, but no Celery/ARQ/asyncio worker loop continuously dispatches pending events.
5. **No Consumption History Ledger (P1):** `forecasting.py` derives demand series from `requests` rows rather than an immutable stock-movement/consumption ledger.
6. **Large Route Files (P2):** `industrial_routes.py` (`1,515` LOC) and `main.py` (`1,214` LOC) should be refactored into domain routers (`search`, `inventory`, `sourcing`, `tasks`, `forecasting`, `auth`, `admin`).
7. **Missing E2E & Load Tests (P1):** No Playwright browser E2E suite or k6 load-test scripts exist yet.
8. **ERP Connectors Not Implemented (P2):** No SAP OData, TallyPrime, Zoho Books, or NetSuite adapters exist yet.
