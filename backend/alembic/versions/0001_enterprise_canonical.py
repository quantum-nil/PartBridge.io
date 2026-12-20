"""Enterprise canonical schema: stock_movements, purchase_orders, assets, indexes, auth_sessions, outbox.

Revision ID: 0001_enterprise_canonical
Revises:
Create Date: 2026-12-20
"""

from __future__ import annotations

from alembic import op

revision = "0001_enterprise_canonical"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Additive, non-destructive tables preserving all existing records.
    op.execute(
        """CREATE TABLE IF NOT EXISTS stock_movements (
            id TEXT PRIMARY KEY,
            org_id TEXT NOT NULL,
            listing_id TEXT NOT NULL,
            part_id TEXT NOT NULL,
            movement_type TEXT NOT NULL,
            qty_delta INTEGER NOT NULL,
            qty_before INTEGER NOT NULL,
            qty_after INTEGER NOT NULL CHECK (qty_after >= 0),
            unit_cost REAL,
            reference_type TEXT,
            reference_id TEXT,
            idempotency_key TEXT UNIQUE,
            actor_id TEXT NOT NULL DEFAULT 'system',
            reason TEXT,
            created_at TEXT NOT NULL
        )"""
    )
    op.execute(
        """CREATE TABLE IF NOT EXISTS purchase_orders (
            id TEXT PRIMARY KEY,
            po_number TEXT NOT NULL,
            buyer_org_id TEXT NOT NULL,
            supplier_org_id TEXT NOT NULL,
            request_id TEXT,
            offer_id TEXT,
            currency TEXT NOT NULL DEFAULT 'INR',
            total_amount REAL NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'draft',
            idempotency_key TEXT UNIQUE,
            approved_by TEXT,
            approved_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (buyer_org_id, po_number)
        )"""
    )
    op.execute(
        """CREATE TABLE IF NOT EXISTS assets (
            id TEXT PRIMARY KEY,
            org_id TEXT NOT NULL,
            asset_code TEXT NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'general',
            criticality TEXT NOT NULL DEFAULT 'essential',
            status TEXT NOT NULL DEFAULT 'operational',
            created_at TEXT NOT NULL,
            UNIQUE (org_id, asset_code)
        )"""
    )
    op.execute("CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events (entity_type, entity_id)")
    op.execute("CREATE INDEX IF NOT EXISTS idx_requests_buyer_status ON requests (buyer_org_id, status)")
    op.execute("CREATE INDEX IF NOT EXISTS idx_offers_supplier_status ON offers (supplier_org_id, status)")
    op.execute("CREATE INDEX IF NOT EXISTS idx_inventory_org_part ON inventory_listings (supplier_org_id, part_id)")
    op.execute("CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON industrial_tasks (due_date)")
    op.execute("CREATE INDEX IF NOT EXISTS idx_notifications_role_read ON notifications (target_role, is_read)")


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS idx_notifications_role_read")
    op.execute("DROP INDEX IF EXISTS idx_tasks_due_date")
    op.execute("DROP INDEX IF EXISTS idx_inventory_org_part")
    op.execute("DROP INDEX IF EXISTS idx_offers_supplier_status")
    op.execute("DROP INDEX IF EXISTS idx_requests_buyer_status")
    op.execute("DROP INDEX IF EXISTS idx_audit_entity")
    op.execute("DROP TABLE IF EXISTS assets")
    op.execute("DROP TABLE IF EXISTS purchase_orders")
    op.execute("DROP TABLE IF EXISTS stock_movements")
