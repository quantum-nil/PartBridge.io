# PartBridge.io — System Architecture

> Reflects the actual implemented modular monolith architecture verified from source code.

## High-Level Architecture

```
Browser (React 19 + Vite + Tailwind v4)
  ├── CommandSearch (Ctrl/Cmd+K) & SmartSearchInput (keystroke-1 typeahead)
  ├── PartFinderView, VisionScannerView, CadViewer3D (Three.js + ONNX/Tesseract)
  ├── InventoryView, RequestsAndOffersViews, SellerRequestQueue, TaskBoardView, AdminQAView
  └── Vite Manual Chunks (react-vendor, three-vendor, charts-vendor, ocr-vendor)
            │
            ▼  REST / JSON  (/api/*)
FastAPI Modular Monolith (backend/)
  ├── main.py                — App lifecycle, CORS, security headers, X-Request-ID, core CRUD & matching
  ├── enterprise_routes.py   — AI logs, Vision upload, attachments, billing, forecasts, notifications
  ├── industrial_routes.py   — Features 54–85+ (inventory health, SLA, timeline, hybrid search, optimization)
  ├── auth.py                — PBKDF2-SHA256, HS256 JWT w/ jti, refresh rotation, revocation, tenant guard
  ├── hybrid_search.py       — Okapi BM25 + Character Trigram Jaccard + Reciprocal Rank Fusion (RRF)
  ├── forecasting.py         — Croston, SBA, TSB forecasting, EOQ/Safety Stock/ROP, supplier optimizer
  ├── ai_services.py         — Prompt-injection sanitization, Pydantic-validated Gemini extraction + fallback
  ├── gemini_client.py       — Shared stdlib HTTPS client for Gemini JSON/Vision generation
  ├── outbox.py              — Transactional outbox enqueue/poll/retry/dead-letter layer
  ├── integrations.py        — Env-gated Email (Resend/SMTP), Webhook, WhatsApp, Stripe/Razorpay adapters
  └── database.py            — Dual SQLite (WAL) / PostgreSQL (psycopg) persistence layer
            │
            ▼
Database Layer
  ├── Dev / Local: SQLite (WAL mode, 19 core tables + auth_sessions + outbox_events)
  └── Production:  PostgreSQL (`backend/postgres_schema.sql` — pg_trgm, tsvector, optional pgvector, RLS)
```

## Design Principles
1. **Modular monolith first:** Domain routers share one deployable FastAPI service with zero unnecessary network hops.
2. **Graceful degradation:** Every external AI/payment/notification integration falls back deterministically when credentials are absent.
3. **Human-in-the-loop safety:** AI suggestions, OCR rows, and vision matches never auto-approve engineering compatibility or execute financial actions.
4. **Backward compatibility:** All existing `/api/*` paths and SQLite workflows remain intact as enterprise layers are added.
5. **Measured reliability:** Outbox events provide idempotent, retry-safe integration delivery with dead-letter visibility.

## Core Data Tables
- **Catalog & Supply:** `parts`, `part_attributes`, `inventory_listings`, `organisations`, `attachments`, `attachment_contents`
- **Demand & Sourcing:** `requests`, `matches`, `offers`, `request_reviews`, `shipments`
- **Operations:** `industrial_tasks`, `task_comments`, `recurring_task_templates`, `notifications`
- **Governance & Auth:** `users`, `auth_sessions`, `audit_events`, `ai_extraction_logs`, `subscriptions`, `outbox_events`
