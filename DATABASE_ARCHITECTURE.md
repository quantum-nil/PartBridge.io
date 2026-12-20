# PartBridge.io — Database Architecture (`DATABASE_ARCHITECTURE.md`)

> Reflects the modernized canonical schema implemented in `backend/postgres_schema.sql`, `backend/alembic/versions/0001_enterprise_canonical.py`, and `backend/data_modernization.py`.

## 1. Source of Truth & Dev Parity
- **Production Source of Truth:** PostgreSQL (`backend/postgres_schema.sql`) with `pg_trgm` GIN indexes, generated `tsvector` FTS index, optional `pgvector` HNSW column, `NUMERIC(14,2)` monetary precision, explicit `uom`, and **Row-Level Security (RLS)**.
- **Lightweight Local Development:** SQLite WAL (`backend/partbridge.db`), upgraded idempotently via `apply_enterprise_schema_upgrade()` with zero data loss.
- **Versioned Migrations:** Alembic configured at `backend/alembic.ini`, `backend/alembic/env.py`, and reversible baseline migration `0001_enterprise_canonical.py`.

## 2. Canonical Domain Coverage
| Domain | Tables | Key Integrity Guarantees |
|---|---|---|
| **Organization** | `organisations`, `organization_settings`, `organization_sites`, `memberships` | Tenant-unique `(org_id, site_code)` and `(org_id, user_id)` |
| **Identity & RBAC** | `users`, `roles`, `permissions`, `role_permissions`, `auth_sessions` | Unique hashed refresh tokens, rotation lineage, revocation timestamp |
| **Industrial Catalog** | `manufacturers`, `part_categories`, `parts`, `part_aliases`, `part_cross_references`, `part_attributes` | `pg_trgm` + `tsvector` GIN indexes, self-reference check on cross-refs |
| **Inventory & Ledger** | `warehouses`, `inventory_listings`, `stock_movements`, `reorder_policies`, `inventory_forecasts` | `CHECK (quantity >= 0)`, optimistic `version` token, immutable idempotent ledger |
| **Procurement** | `requests`, `matches`, `offers`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `invoices`, `shipments` | Tenant-unique PO/GRN/Invoice numbers, idempotency keys, approval threshold |
| **Maintenance** | `assets`, `maintenance_work_orders`, `industrial_tasks`, `recurring_task_templates`, `task_comments` | Tenant-unique `(org_id, asset_code)`, VED criticality check |
| **Enterprise Ops** | `erp_connections`, `integration_events`, `audit_events`, `outbox_events`, `background_jobs`, `notifications` | Unique `(provider, external_event_id)` and outbox `idempotency_key` |

## 3. Row-Level Security (PostgreSQL)
RLS is enabled on `requests`, `inventory_listings`, `offers`, `stock_movements`, `purchase_orders`, and `assets`, keyed on transaction-local setting:
```sql
SELECT set_config('app.current_org_id', '<org_id>', true);
```

## 4. Validated Import Pipeline (`backend/data_modernization.py`)
Supports **CSV** and **JSON** with custom `column_map`, normalized-MPN duplicate detection, `dry_run=True` preview, per-row error reporting, and safe partial rejection.
