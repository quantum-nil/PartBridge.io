# PartBridge.io

Deployment instructions are available in the [deployment guide](docs/DEPLOYMENT.md).
Render and Neon PostgreSQL deployment is covered in the [Neon deployment guide](docs/NEON_DEPLOYMENT.md).
The [production plan](docs/PRODUCTION_PLAN.md) covers hosting, rollout and cost estimates.
Demo and Gemini setup are covered in the [demo and AI guide](docs/DEMO_AND_AI.md).

**AI-Powered Industrial Spare Parts Discovery, Explainable Matching & Large-Scale Operations SaaS**

> Turning fragmented industrial inventory and chaotic breakdown procurement into a trusted, explainable, audit-ready discovery network — built for factories, suppliers, repair shops, and multi-plant operations.

[![PartBridge CI](https://github.com/quantum-nil/PartBridge.io/actions/workflows/ci.yml/badge.svg)](https://github.com/quantum-nil/PartBridge.io/actions/workflows/ci.yml)

---

## Executive Summary

When a critical machine stops on a factory floor, the replacement component often already sits on a shelf a few kilometres away — at another plant, local dealer, or refurbishment workshop. Yet maintenance teams lose hours (or days) calling suppliers because inventory is fragmented, part descriptions are inconsistent, stock counts go stale, and keyword search cannot safely reason about engineering tolerances.

**PartBridge.io** solves both halves of the problem in one unified SaaS platform:
1. **Intelligent Spare-Parts Discovery & Explainable Matching** — helps buyers describe parts in plain language, MPN, voice, or photo; normalizes units and aliases; enforces deterministic hard constraints; ranks nearby verified suppliers; and manages the full enquiry-to-dispatch lifecycle.
2. **Industrial-Scale Task Operations** — embeds a Kanban/Table task engine with SLA escalation, recurring preventive maintenance (PM) templates, team workload balancing, shift handoff comment threads, checklists, bulk updates, and CSV exports directly inside procurement workflows.

---

## The Core Ideas Behind PartBridge

1. **Discovery ≠ Engineering Approval**
   LLMs are great at interpreting messy human descriptions, not certifying safety-critical compatibility. PartBridge uses a **hybrid engine**: deterministic rules enforce mandatory dimensions/ratings (`bore_mm`, `outer_diameter_mm`, `width_mm`, `voltage_v`, `power_kw`, `pressure_bar`, `shaft_mm`) and AI assists only with extraction, alias expansion, and retrieval. Conflicting or zero-stock items are **blocked from compatible results**, never silently recommended.
2. **Trust by Design (Freshness & Provenance)**
   A listing that was accurate three weeks ago is a costly dead end today. Every listing surfaces its **freshness tier** (`fresh`, `recent`, `aging`, `stale`), supplier verification state, condition label (`new_oem`, `new_aftermarket`, `refurbished`, `reusable_inspected`), bin location, and distance.
3. **Explainable Ranking Over Black-Box Sorting**
   Candidates that pass hard filters are scored with a transparent, auditable formula:
   ```text
   RankScore = 0.40 × attribute_match
             + 0.20 × stock_confidence
             + 0.15 × supplier_verification
             + 0.15 × proximity_score
             + 0.10 × response_reliability
   ```
   Every result shows matched evidence, missing fields, conflicts, and freshness warnings.
4. **Graceful Offline-First Resilience**
   External AI, email, WhatsApp, or payment gateways must never halt a factory breakdown workflow. PartBridge runs a **deterministic local extraction & fallback engine** out of the box and seamlessly upgrades to live external providers once `.env` credentials are supplied.
5. **From Search to Execution**
   Finding a part is only step one. Urgent (`production_stopped` / `high`) requests automatically generate linked industrial to-do tasks so procurement, reliability engineering, storekeepers, and dispatch stay synchronized until the machine restarts.

---

## What Makes PartBridge Different

| Capability | Generic B2B Marketplaces & Directories | PartBridge.io |
| :--- | :--- | :--- |
| **Search Input** | Keyword-only exact string lookup | Natural language, voice input, MPN, alias expansion, image-assisted hints & OCR catalogue drafts |
| **Compatibility Safety** | Returns look-alike parts with no warning | Hard-filters critical dimension/rating conflicts & flags non-exact matches for engineer review |
| **Result Transparency** | Product cards with little or no evidence | Full `RankScore` component bars, matched fields, missing critical specs & conflict reasons |
| **Inventory Reliability** | Static catalogues with outdated counts | Timestamped freshness tiers, stock-confirmation workflow & stale-stock penalties/alerts |
| **Supplier Privacy** | All-or-nothing public listings | Private listings (`is_private`) with controlled disclosure until enquiry acceptance |
| **Post-Search Workflow** | Stops at a phone number or link | Built-in enquiry → quote → accept → dispatch tracking → fulfillment + audit log |
| **Operational Execution** | No maintenance/task layer | Industrial Kanban/Table task board, SLA escalation, recurring PM templates, workload view & shift threads |

---

## The MVP Factor (Live & Verified Today)

PartBridge demonstrates a complete end-to-end industrial workflow out of the box:

- **Supplier Onboarding & Inventory Hub:** Manual CRUD, inline stock adjustments, one-click freshness confirmation, QR/bin tag modal, CSV template download, and validated bulk CSV import.
- **Multi-Modal Discovery (`AI Part Finder`):** Plain-language extraction with prompt-injection sanitization & model-version logging (`ai_extraction_logs`), voice-to-text input, **Image-Assisted Discovery** (`P2`), and **OCR Catalogue Upload** with human-review draft confirmation (`P2`).
- **7-Stage Hybrid Matching Engine:** Parse → Normalize → Hard Filter → Retrieve → Rank → Explain → Verify, with Haversine proximity ranking across industrial clusters.
- **Enquiry, Offer & Logistics Lifecycle:** Send enquiry → supplier quotes/rejects → buyer accepts → dispatch shipment tracking (`label_created` → `picked_up` → `in_transit` → `out_for_delivery` → `delivered`) → fulfilled.
- **Industrial-Scale Task Board:** Kanban + Table + Team Workload + Recurring PM views, inline checklists, comment/shift-handoff threads, bulk status actions, SLA auto-escalation, server-side pagination (`/api/tasks/paged`), and CSV export (`/api/tasks/export.csv`).
- **Governance, Billing & QA:** Role-based demo workspace (Buyer / Supplier / Admin), JWT auth & PBKDF2 password hashing, KYB document attachment vault, immutable audit trail, SaaS billing ledger, directional demand-forecast preview, and **automated Section 16.1 8-point functional benchmark (`8/8` / `100.0%` passing)**.
- **3D CAD Viewer & AI Vision Pipeline:** Interactive Three.js CAD viewer, factory catalog, parts breakdown browser, and Gemini-powered vision scanner. The optional offline YOLO training experiment is in `ml/`.
- **Luxury Landing, Auth & Operations Studio (14 Modules):** Role-specific responsive navigation with dedicated Landing & Login experiences (`LandingPage.jsx`, `LoginPage.jsx`), duplicate-request warnings, task deletion confirmations, engineer sign-off highlights for alternative matches, and the **Operations Studio** (`01Feature.jsx`–`14Feature.jsx`):
  1. Part Compatibility Checker
  2. Supplier Quote Comparison
  3. Live Inventory Monitor
  4. Procurement Workflow
  5. Industrial Parts Digital Twin
  6. Predictive Maintenance Dashboard
  7. Duplicate Request Review
  8. Supplier Reliability Score
  9. AI Procurement Assistant
  10. Photo-to-Part Recognition
  11. Nameplate OCR Scanner
  12. Alternative Part Recommendations
  13. Inventory Demand Forecasting
  14. AI Quote Summarizer
- **Luxury Glassmorphism UI:** React 19 + Vite + Tailwind CSS v4 featuring bundled local **Sansation** typography, warm alabaster/obsidian/bronze glass surfaces, animated shader lighting wash, and Recharts analytics.

---

## SaaS Business Model

PartBridge operates as a **multi-sided B2B industrial SaaS** with a land-and-expand rollout strategy — starting inside one dense industrial cluster and narrow part categories before scaling regionally.

### Subscription Tiers

| Tier | Target Customer | Price *(Illustrative)* | Limits & Included Capabilities |
| :--- | :--- | :---: | :--- |
| **Starter** | Local dealers, small repair shops | **₹1,000 / mo** | Up to 50 SKUs, 250 AI extractions/mo, exact & hybrid matching, CSV import, basic task board |
| **Pro** | Active factories & mid-size distributors | **₹4,999 / mo** | Up to 500 SKUs, 2,500 AI extractions/mo, priority SLA escalation, OCR catalogue parsing, image-assisted discovery, audit exports |
| **Enterprise** | Multi-plant manufacturing groups | **₹14,999 / mo** | Up to 10,000 SKUs, 50,000 AI extractions/mo, multi-plant RBAC & SSO, dedicated PostgreSQL cluster, ERP/webhook integrations, 24×7 SLA support |

### Additional Revenue Streams
- **Transaction / Referral Fee** on verified fulfilled spares (where commercially and legally appropriate).
- **ERP & CMMS Integration Add-Ons** (SAP, Tally, Odoo, in-house maintenance systems).
- **Logistics Coordination Partnerships** for same-day industrial cluster couriers.
- **Enterprise Private Networks** — approved supplier pools with controlled stock visibility.

> **Illustrative Cluster Arithmetic:** Onboarding 50 Starter suppliers at ₹1,000/mo yields **₹50,000 MRR (₹6,00,000 ARR)** before expenses; a blended mix of 40 Starter + 15 Pro + 5 Enterprise accounts yields **₹1,89,935 MRR (₹22.79L ARR)**. These figures are directional examples only, not validated pricing or revenue forecasts.

---

## Future Roadmap & Capabilities

| Phase | Capabilities |
| :--- | :--- |
| **Phase 1 — Live Cloud Activation** *(env-ready in codebase)* | Plug credentials into `.env` to activate live **Gemini** extraction, **Resend / SMTP** email alerts, **Meta WhatsApp Cloud API**, HTTP **webhooks**, and **Stripe / Razorpay** checkout + HMAC-verified webhooks. |
| **Phase 2 — Production Scale** | Swap local SQLite runtime for **PostgreSQL / Supabase** (`backend/postgres_schema.sql` with `pg_trgm` & optional `pgvector`), Alembic migrations, Redis-backed distributed rate limiting, and S3/Supabase object storage for attachments. |
| **Phase 3 — Intelligent Industrial Mesh** | Full-scale vision model identification for damaged parts, automated PDF/scanned catalogue OCR pipelines, multi-step approval chains, real-time courier tracking APIs, and cross-cluster routing. |
| **Phase 4 — Predictive Maintenance Network** | True time-series **demand forecasting** trained on verified historical breakdown & consumption data, automated safety-stock replenishment triggers, and ERP-native purchase-order automation. |

---

## Tech Stack & Architecture

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, Three.js WebGL, Recharts, Lucide Icons, local **Sansation** font family |
| **AI / Vision** | Deterministic + LLM-validated extraction, cosine similarity retrieval, Gemini vision and optional offline YOLO11 training pipeline (`ml/`) |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, stdlib PBKDF2 + HS256 JWT auth, rate-limit & CORS middleware |
| **Database** | SQLite (WAL mode) locally; PostgreSQL reference schema (`pg_trgm` + optional `pgvector`) ready |
| **Integrations** | Env-driven adapters (`backend/config.py`, `backend/integrations.py`) for Gemini, Resend/SMTP, WhatsApp Cloud API, HTTP Webhooks, Stripe/Razorpay |
| **CI / Deploy** | GitHub Actions (`.github/workflows/ci.yml`), `backend/Dockerfile`, `docker-compose.yml`, `render.yaml`, `frontend/vercel.json` |

---

## Quick Start

### Windows One-Click Launch
```powershell
.\start-partbridge.ps1
```

### Manual Setup

1. **Configure Environment (Optional)**
   ```bash
   cp .env.example .env
   ```
   Core search, matching, task management, OCR drafts, and the 8-point QA benchmark work immediately with zero external keys. Check live provider readiness anytime at `GET /api/system/integrations`.

2. **Backend (`http://127.0.0.1:8000`)**
   ```bash
   cd backend
   pip install -r requirements.txt
   python seed.py
   python seed_enterprise.py
   uvicorn main:app --reload --port 8000
   ```

3. **Frontend (`http://127.0.0.1:5173`)**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

4. **Run Automated Tests**
   ```bash
   cd backend
   python tests/test_partbridge.py
   ```

> **Demo Auth Account:** `arjun@vidarbhaforge.demo` / `password123` (seeded locally by `seed_enterprise.py`).

---

## Simulated Data & Safety Notice

- Seed data represents a **simulated Nagpur MIDC industrial cluster** for demonstration and testing purposes. Real commercial rollout requires replacing simulated records with verified pilot suppliers and validated KYB documents.
- **Safety Principle:** Semantic similarity, image hints, and OCR extraction assist discovery only. Safety-critical compatibility requires validated engineering specifications and qualified human approval.

## License

Licensed under the terms in [`LICENSE`](LICENSE).
