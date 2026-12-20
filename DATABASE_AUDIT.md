# PartBridge.io — Database Audit

> Verified directly against `backend/partbridge.db` (SQLite WAL) and `backend/postgres_schema.sql`.

## 1. Live SQLite Inventory (21 Tables, 7 Explicit Indexes)

| Table | Rows | Foreign Keys | Explicit Index Status |
|---|---:|---:|---|
| `ai_extraction_logs` | 3 | 0 | Missing index on `created_at` |
| `attachment_contents` | 0 | 1 | PK only |
| `attachments` | 0 | 0 | Missing index on `(entity_type, entity_id)` |
| `audit_events` | 10 | 0 | **Missing index on `(entity_type, entity_id)` and `timestamp`** |
| `auth_sessions` | 0 | 0 | Missing FK to `users(id)` and index on `(user_id, revoked_at)` |
| `industrial_tasks` | 12 | 2 | Indexed: `status`, `priority` (missing `due_date`, `linked_request_id`, `assignee_name`) |
| `inventory_listings` | 16 | 2 | Indexed: `status` (missing `supplier_org_id`, `part_id`, `confirmed_at`) |
| `matches` | 5 | 2 | Indexed: `request_id` (missing `listing_id`) |
| `notifications` | 5 | 0 | **Missing index on `(target_role, is_read)`** |
| `offers` | 3 | 3 | Indexed: `request_id` (missing `supplier_org_id`, `status`) |
| `organisations` | 7 | 0 | Missing index on `(type, cluster)` |
| `outbox_events` | 0 | 0 | Missing index on `(status, next_attempt_at)` |
| `part_attributes` | 36 | 1 | Missing index on `(part_id, attribute_name)` |
| `parts` | 14 | 0 | Indexed: `mpn` (missing `category`, `manufacturer`) |
| `recurring_task_templates` | 3 | 0 | OK for small table |
| `request_reviews` | 0 | 3 | PK/FKs present |
| `requests` | 5 | 3 | Indexed: `status` (missing `buyer_org_id`, `mpn`, `urgency`) |
| `shipments` | 1 | 2 | Missing index on `request_id`, `offer_id` |
| `subscriptions` | 7 | 1 | OK for small table |
| `task_comments` | 3 | 1 | Missing index on `task_id` |
| `users` | 3 | 1 | Missing explicit index on `org_id` |

## 2. Critical Database Deficiencies
1. **No Alembic Migration Pipeline (P0):** Schema evolution relies on ad-hoc `CREATE TABLE IF NOT EXISTS` statements across `database.py`, `auth.py`, and `outbox.py`.
2. **Missing Domain Tables for Enterprise MRO (P1):**
   - `assets` (equipment hierarchy, serial numbers, criticality VED rating)
   - `stock_movements` (immutable consumption/receipt ledger needed for true Croston/SBA/TSB time series)
   - `purchase_orders` & `goods_receipts` (formal PO → GRN → Invoice 3-way match)
   - `approval_rules` (multi-tier budget thresholds)
3. **PostgreSQL Parity Gap (P1):** `postgres_schema.sql` now includes core tables, `pg_trgm`, `tsvector`, `auth_sessions`, `outbox_events`, and RLS policies, but has not yet been applied/verified against a live PostgreSQL instance in CI.
4. **Missing SQLite Indexes (P1):** Only 7 explicit secondary indexes exist; adding composite indexes on `requests(buyer_org_id, status)`, `offers(supplier_org_id, status)`, `inventory_listings(supplier_org_id, part_id)`, `audit_events(entity_type, entity_id)`, and `industrial_tasks(due_date)` will prevent full-table scans as data grows.
