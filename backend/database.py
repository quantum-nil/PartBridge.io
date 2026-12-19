"""PartBridge relational database layer using SQLite (WAL mode).
Implements all 9 core tables from the PartBridge specification plus industrial_tasks
for large-scale industrial to-do & procurement task management.
"""

from __future__ import annotations

import json
import os
import sqlite3
import re
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

import config  # noqa: F401 - load local environment before selecting a database

DB_PATH = Path(os.environ.get("PARTBRIDGE_DB", Path(__file__).parent / "partbridge.db"))
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()


class PostgresConnection:
    """Expose the small SQLite-style connection interface used by the app."""

    def __init__(self, connection: Any):
        self.connection = connection

    def execute(self, sql: str, parameters: Any = None) -> Any:
        if parameters is None:
            return self.connection.execute(sql)
        # Application statements use ? placeholders and pass values separately.
        return self.connection.execute(sql.replace("%", "%%").replace("?", "%s"), parameters)

    def executescript(self, sql: str) -> None:
        sql = sql.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "BIGSERIAL PRIMARY KEY")
        sql = re.sub(r"\bREAL\b", "DOUBLE PRECISION", sql)
        self.connection.execute(sql, prepare=False)

    def commit(self) -> None:
        self.connection.commit()

    def rollback(self) -> None:
        self.connection.rollback()

    def close(self) -> None:
        self.connection.close()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection | PostgresConnection:
    if DATABASE_URL:
        if not DATABASE_URL.startswith(("postgres://", "postgresql://")):
            raise ValueError("DATABASE_URL must be a PostgreSQL connection URL")
        import psycopg
        from psycopg.rows import dict_row

        return PostgresConnection(psycopg.connect(DATABASE_URL, row_factory=dict_row))
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection | PostgresConnection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS organisations (
    id TEXT PRIMARY KEY,
    legal_name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('buyer_factory', 'supplier_dealer', 'repair_shop', 'platform_admin')),
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK(verification_status IN ('verified', 'pending', 'flagged', 'suspended')),
    address TEXT NOT NULL,
    cluster TEXT NOT NULL DEFAULT 'MIDC Hingna',
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    response_reliability REAL NOT NULL DEFAULT 0.80,
    median_response_mins INTEGER NOT NULL DEFAULT 35,
    contact_email TEXT,
    contact_phone TEXT,
    gst_code TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('buyer', 'supplier', 'admin')),
    title TEXT NOT NULL DEFAULT 'Operator',
    organisation_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    avatar_initials TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parts (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    canonical_name TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    mpn TEXT NOT NULL,
    model TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    machine_compatibility TEXT NOT NULL DEFAULT '',
    aliases_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS part_attributes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    part_id TEXT NOT NULL REFERENCES parts(id) ON DELETE CASCADE,
    attribute_key TEXT NOT NULL,
    value TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    is_critical INTEGER NOT NULL DEFAULT 0,
    UNIQUE(part_id, attribute_key)
);

CREATE TABLE IF NOT EXISTS inventory_listings (
    id TEXT PRIMARY KEY,
    supplier_org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    part_id TEXT NOT NULL REFERENCES parts(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 0,
    unit_price REAL,
    currency TEXT NOT NULL DEFAULT 'INR',
    condition TEXT NOT NULL CHECK(condition IN ('new_oem', 'new_aftermarket', 'refurbished', 'reusable_inspected')),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'reserved', 'sold_out', 'flagged', 'private')),
    bin_location TEXT NOT NULL DEFAULT 'A1-01',
    warranty_months INTEGER NOT NULL DEFAULT 6,
    is_private INTEGER NOT NULL DEFAULT 0,
    confirmed_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    buyer_org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    created_by TEXT REFERENCES users(id),
    part_id TEXT REFERENCES parts(id),
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    mpn TEXT NOT NULL DEFAULT '',
    manufacturer TEXT NOT NULL DEFAULT '',
    free_text TEXT NOT NULL,
    specs_json TEXT NOT NULL DEFAULT '{}',
    extracted_json TEXT NOT NULL DEFAULT '{}',
    missing_fields_json TEXT NOT NULL DEFAULT '[]',
    quantity INTEGER NOT NULL DEFAULT 1,
    urgency TEXT NOT NULL CHECK(urgency IN ('production_stopped', 'high', 'medium', 'low')),
    condition_pref TEXT NOT NULL DEFAULT 'any',
    delivery_cluster TEXT NOT NULL DEFAULT 'MIDC Hingna',
    lat REAL NOT NULL DEFAULT 21.1162,
    lon REAL NOT NULL DEFAULT 78.9963,
    needed_by TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'matched', 'enquired', 'progressing', 'fulfilled', 'closed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    listing_id TEXT NOT NULL REFERENCES inventory_listings(id) ON DELETE CASCADE,
    rank_score REAL NOT NULL,
    attribute_match REAL NOT NULL,
    stock_confidence REAL NOT NULL,
    supplier_verification REAL NOT NULL,
    proximity_score REAL NOT NULL,
    response_reliability REAL NOT NULL,
    distance_km REAL NOT NULL,
    match_type TEXT NOT NULL CHECK(match_type IN ('exact_match', 'possible_alternative', 'requires_engineer_review', 'excluded_hard_filter')),
    explanation_json TEXT NOT NULL,
    freshness_status TEXT NOT NULL,
    age_days REAL NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS offers (
    id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    listing_id TEXT NOT NULL REFERENCES inventory_listings(id) ON DELETE CASCADE,
    supplier_org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    quantity_offered INTEGER NOT NULL,
    price_optional REAL,
    currency TEXT NOT NULL DEFAULT 'INR',
    lead_time_hours INTEGER NOT NULL DEFAULT 24,
    message TEXT NOT NULL DEFAULT '',
    buyer_note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'enquiry_sent' CHECK(status IN ('enquiry_sent', 'quoted', 'accepted', 'rejected', 'withdrawn', 'completed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS request_reviews (
    request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    supplier_org_id TEXT NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK(status IN ('reviewing', 'declined', 'quoted')),
    note TEXT NOT NULL DEFAULT '',
    offer_id TEXT REFERENCES offers(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (request_id, supplier_org_id)
);

CREATE TABLE IF NOT EXISTS audit_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    details_json TEXT NOT NULL DEFAULT '{}',
    timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS industrial_tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL CHECK(category IN ('procurement', 'engineering_review', 'stock_verification', 'logistics', 'supplier_onboarding', 'maintenance', 'qa_compliance')),
    priority TEXT NOT NULL CHECK(priority IN ('critical', 'high', 'medium', 'low')),
    status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo', 'in_progress', 'blocked', 'review', 'done')),
    assignee_name TEXT NOT NULL DEFAULT 'Unassigned',
    assignee_role TEXT NOT NULL DEFAULT 'buyer',
    department TEXT NOT NULL DEFAULT 'Maintenance',
    plant_cluster TEXT NOT NULL DEFAULT 'MIDC Hingna',
    linked_request_id TEXT REFERENCES requests(id) ON DELETE SET NULL,
    linked_listing_id TEXT REFERENCES inventory_listings(id) ON DELETE SET NULL,
    checklist_json TEXT NOT NULL DEFAULT '[]',
    tags_json TEXT NOT NULL DEFAULT '[]',
    due_date TEXT NOT NULL,
    estimated_mins INTEGER NOT NULL DEFAULT 30,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_parts_mpn ON parts(mpn);
CREATE INDEX IF NOT EXISTS idx_inventory_status ON inventory_listings(status);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
CREATE INDEX IF NOT EXISTS idx_matches_request ON matches(request_id);
CREATE INDEX IF NOT EXISTS idx_offers_request ON offers(request_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON industrial_tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_priority ON industrial_tasks(priority);

CREATE TABLE IF NOT EXISTS ai_extraction_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    model_version TEXT NOT NULL,
    engine TEXT NOT NULL,
    raw_input TEXT NOT NULL,
    output_json TEXT NOT NULL,
    user_correction_json TEXT NOT NULL DEFAULT '{}',
    actor_role TEXT NOT NULL DEFAULT 'buyer',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    stored_filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    category TEXT NOT NULL DEFAULT 'document',
    uploaded_by TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attachment_contents (
    attachment_id TEXT PRIMARY KEY REFERENCES attachments(id) ON DELETE CASCADE,
    content BYTEA NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    target_role TEXT NOT NULL DEFAULT 'all',
    severity TEXT NOT NULL DEFAULT 'info' CHECK(severity IN ('critical', 'warning', 'info', 'success')),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'in_app',
    is_read INTEGER NOT NULL DEFAULT 0,
    entity_type TEXT,
    entity_id TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_comments (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES industrial_tasks(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    author_role TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recurring_task_templates (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'maintenance',
    priority TEXT NOT NULL DEFAULT 'medium',
    cadence_label TEXT NOT NULL DEFAULT 'Weekly (Mon 08:00)',
    rrule TEXT NOT NULL DEFAULT 'FREQ=WEEKLY;BYDAY=MO',
    assignee_name TEXT NOT NULL DEFAULT 'Arjun Deshmukh',
    department TEXT NOT NULL DEFAULT 'Maintenance',
    plant_cluster TEXT NOT NULL DEFAULT 'MIDC Hingna',
    estimated_mins INTEGER NOT NULL DEFAULT 45,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_triggered_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipments (
    id TEXT PRIMARY KEY,
    offer_id TEXT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
    request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    carrier TEXT NOT NULL,
    tracking_code TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'label_created' CHECK(status IN ('label_created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered')),
    eta_hours INTEGER NOT NULL DEFAULT 12,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
    org_id TEXT PRIMARY KEY REFERENCES organisations(id) ON DELETE CASCADE,
    plan_tier TEXT NOT NULL DEFAULT 'starter' CHECK(plan_tier IN ('starter', 'pro', 'enterprise')),
    monthly_price_inr INTEGER NOT NULL DEFAULT 1000,
    listing_limit INTEGER NOT NULL DEFAULT 50,
    ai_quota_monthly INTEGER NOT NULL DEFAULT 250,
    ai_used_monthly INTEGER NOT NULL DEFAULT 18,
    status TEXT NOT NULL DEFAULT 'active',
    updated_at TEXT NOT NULL
);
"""


def init_db() -> None:
    if not DATABASE_URL:
        DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with db_session() as conn:
        conn.executescript(SCHEMA_SQL)
        if isinstance(conn, PostgresConnection):
            conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT ''")
            return
        # Safe additive migration for existing DBs: add users.password_hash if missing
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
        if "password_hash" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''")


def log_audit(
    conn: sqlite3.Connection,
    actor_id: str,
    actor_role: str,
    entity_type: str,
    entity_id: str,
    action: str,
    details: dict[str, Any] | None = None,
) -> None:
    conn.execute(
        """
        INSERT INTO audit_events (actor_id, actor_role, entity_type, entity_id, action, details_json, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            actor_id,
            actor_role,
            entity_type,
            entity_id,
            action,
            json.dumps(details or {}),
            utc_now_iso(),
        ),
    )


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if row is None:
        return None
    return dict(row)
