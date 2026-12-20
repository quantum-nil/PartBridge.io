# PartBridge.io — Current System Architecture Audit

## Runtime Topology
```
Client Browser (React 19, Vite 6.4, Tailwind v4, Three.js, Recharts, Tesseract/ONNX)
   │  HTTP / JSON  (Vite dev proxy -> /api/*)
   ▼
FastAPI Modular Monolith (backend/main.py)
   ├── Middleware: CORS -> In-memory Rate Limit -> Request ID / Latency -> Security Headers
   ├── Core Router (main.py — 32 routes)
   ├── Enterprise Router (enterprise_routes.py — 36 routes)
   └── Industrial Router (industrial_routes.py — 37 routes)
         │
         ├── Services: auth.py, matching.py, hybrid_search.py, forecasting.py,
         │             ai_services.py, gemini_client.py, outbox.py, integrations.py
         ▼
Persistence Layer (database.py)
   ├── Local Dev:  SQLite (WAL mode, partbridge.db, 21 tables)
   └── Production: PostgreSQL (psycopg[binary], postgres_schema.sql with pg_trgm, tsvector, RLS)
```

## Verified Strengths
- **Clean Modular Monolith:** Single deployable backend with zero microservice coordination overhead.
- **Dual Database Compatibility:** `PostgresConnection` translates `?` placeholders and DDL types for Neon/PostgreSQL.
- **Frontend Code Splitting:** Main app bundle reduced from `1,700.61 kB` → **`455.19 kB`** (`109.44 kB` gzip) with isolated `react-vendor`, `charts-vendor`, `three-vendor`, and `ocr-vendor` chunks.
- **Security Headers Live:** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, `Content-Security-Policy`, and `X-Request-ID`.
- **Safe AI Architecture:** Untrusted text sanitization, Pydantic JSON validation, deterministic fallbacks, and human-in-the-loop review before publishing OCR drafts.

## Architectural Gaps
1. **No Service/Repository Layer Separation:** Route handlers execute SQL directly inside endpoint functions rather than calling repository classes.
2. **In-Memory Rate Limiter:** `_rate_buckets` in `main.py` does not share state across multiple worker replicas (needs Redis when scaling horizontally).
3. **No Distributed Task Queue:** Transactional outbox (`outbox.py`) exists, but requires a background dispatcher (Celery/Redis or dedicated async worker).
4. **No OpenTelemetry / Prometheus Endpoint:** Only JSON summary (`GET /api/system/metrics-summary`) exists; no `/metrics` Prometheus scrape format or Sentry hook.
5. **No Automated Backup/Restore Pipeline:** Missing scheduled `pg_dump` / SQLite snapshot verification script.
