# PartBridge.io — Maintenance-Linked Procurement Architecture

> Implemented in `backend/maintenance_engine.py` and exposed under `/api/maintenance/*`.

## 1. End-to-End Automated Flow
```
CMMS Asset (hierarchy + VED criticality)
   └── Approved BOM (asset_part_requirements: oem_approved | approved_alternative)
          │
          ▼
Work Order (preventive | corrective | inspection | emergency | scheduled)
   ├── Business-calendar SLA deadline (24x7 for vital/emergency; skips Sundays otherwise)
   └── trigger_work_order_procurement()
          ├── Sums active warehouse stock
          ├── Computes shortage = max(0, required - available)
          ├── If shortage > 0 -> creates idempotent linked RFQ (`rfq_records`)
          ├── Transitions work order -> `awaiting_parts`
          └── Emits transactional outbox event (`maintenance.shortage_rfq_created`)
```

## 2. Descriptive Failure Intelligence & MTBF/MTTR Guard
- Tracks failure frequency by `failure_code` and downtime minutes per asset.
- **Data-sufficiency rule:** `mttr_minutes` and `mtbf_hours` are computed **only** when `>= 2` valid failure/repair events exist; otherwise explicitly returned as `null` with an explanatory `reliability_note`.

## 3. REST Endpoints
- `POST/GET /api/maintenance/assets`
- `POST /api/maintenance/assets/{asset_id}/parts`
- `POST/GET /api/maintenance/work-orders`
- `POST /api/maintenance/work-orders/{work_order_id}/trigger-procurement`
- `POST /api/maintenance/work-orders/{work_order_id}/complete`
- `GET /api/maintenance/analytics`
