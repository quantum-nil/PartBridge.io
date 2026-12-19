# PartBridge.io

**AI-Powered Industrial Spare Parts Discovery, Explainable Matching & Large-Scale Task Operations Platform**

PartBridge helps maintenance teams describe required industrial components in plain language or MPN, search fragmented stock across nearby suppliers and repair shops, compare explainable ranked matches, execute procurement enquiries, and manage large-scale industrial to-do tasks with full auditability.

## Key Features

- **7-Stage Hybrid Matching Engine:** Parse → Normalize → Hard Filter → Retrieve → Rank → Explain → Verify
  - Exact Ranking Formula:
    `RankScore = 0.40 * attribute_match + 0.20 * stock_confidence + 0.15 * supplier_verification + 0.15 * proximity_score + 0.10 * response_reliability`
  - Blocks critical dimension conflicts & zero-stock listings from eligible compatible results.
  - Discovery assists human decision-making and never certifies safety-critical engineering compatibility.
- **Deterministic AI Fallback:** Natural-language extraction works reliably even when no external LLM API key is configured.
- **Large-Scale Industrial Task Board:** Kanban Board & Table views, SLA countdowns, priority/category filtering, inline checklists, bulk updates, and auto-generated urgent tasks from production-stopped requests.
- **Inventory & Bulk CSV Import:** Manual listing CRUD, one-click freshness confirmation, bin/QR preview modal, and validated CSV bulk import.
- **Role-Based Demo Workspace:** Instant Buyer / Supplier / Admin switching with KYB verification, immutable audit trail, and live **8-Point Functional QA Benchmark** (`8/8` passing).
- **Sansation Typography:** Bundled local `Sansation` `.ttf` font family in `frontend/public/fonts/`.

## Tech Stack

- **Frontend:** React 19, Vite 6, Tailwind CSS v4, Recharts, Lucide Icons
- **Backend:** Python FastAPI, Pydantic, SQLite (WAL mode)

## Quick Start

### Windows One-Click Launch
```powershell
.\start-partbridge.ps1
```

### Manual Setup

1. **Backend (`http://127.0.0.1:8000`)**
   ```bash
   cd backend
   pip install -r requirements.txt
   python seed.py
   uvicorn main:app --reload --port 8000
   ```

2. **Frontend (`http://127.0.0.1:5173`)**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

3. **Environment Variables (Optional)**
   Copy `.env.example` to `.env` if you want to override the database path or configure optional LLM keys. `.env` is excluded by `.gitignore`.

## Simulated Data Notice
Seed data represents a simulated Nagpur MIDC industrial cluster for demonstration and testing purposes.
