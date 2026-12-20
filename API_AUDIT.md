# PartBridge.io — API Surface Audit

> Verified directly from `backend/*.py` decorators at `b3c609a`.

## 1. Endpoint Distribution
- **Total Route Definitions:** **105**
- **Unique Route Paths:** **97**
- **`main.py`:** **32** endpoints (core parts, inventory, requests, matching, offers, tasks, health, admin)
- **`enterprise_routes.py`:** **36** endpoints (auth login/register/me, AI logs/corrections, Vision, OCR, attachments, shipments, notifications, billing, forecasts, exports)
- **`industrial_routes.py`:** **37** endpoints (Features 54–85: low-stock, duplicates, clone, bulk-status, SLA, reserve/release, valuation, timeline, heatmap, data-quality, metrics, instant AI typeahead, hybrid BM25/RRF search, auth refresh/logout/sessions, Croston/SBA/TSB forecasting, EOQ/ROP optimization, supplier allocation optimizer, outbox status)

## 2. Structural & Quality Findings
1. **No API Versioning Prefix (P1):** Routes sit directly at `/api/...` rather than `/api/v1/...` (should preserve `/api/...` aliases while introducing `/api/v1/...` for breaking-change safety).
2. **Inconsistent Auth Enforcement (P0):** Only `8` explicit auth-check call sites (`6` in `enterprise_routes.py`, `2` in `main.py`, `0` in `industrial_routes.py`). Mutating endpoints must enforce JWT + role + tenant checks uniformly when `PARTBRIDGE_ENFORCE_AUTH=true`.
3. **Broad Exception Handling (P1):** `23` `except Exception` catches exist across 7 backend files (`industrial_routes.py`: 6, `integrations.py`: 6, `enterprise_routes.py`: 3, `main.py`: 3, `matching.py`: 3, `ai_services.py`: 1, `database.py`: 1). Several swallow Gemini/JSON failures silently — structured error logging and metrics counters are needed.
4. **Pagination Coverage (P1):** `GET /api/tasks/paged` exists, while many list endpoints (`/api/inventory`, `/api/requests`, `/api/offers`, `/api/admin/audit`) still return unbounded arrays. Add cursor/limit-offset pagination before 10k+ row datasets.
5. **External Resilience (P2):** `gemini_client.py` and `integrations.py` lack exponential backoff retry and circuit-breaker tracking for transient HTTP 429/503 responses.
6. **File Size & Maintainability (P2):** `industrial_routes.py` (`1,515` LOC) should be split into focused FastAPI sub-routers (`search_router`, `inventory_ops_router`, `forecasting_router`, `auth_session_router`, `sourcing_router`).
