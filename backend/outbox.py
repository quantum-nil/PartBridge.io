"""Transactional Outbox pattern for reliable, idempotent event delivery.

Supports pending -> processing -> delivered | dead_letter lifecycle with
exponential backoff retry tracking.
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any


def ensure_outbox_table(conn: Any) -> None:
    conn.execute(
        """CREATE TABLE IF NOT EXISTS outbox_events (
            id TEXT PRIMARY KEY,
            event_type TEXT NOT NULL,
            aggregate_type TEXT NOT NULL,
            aggregate_id TEXT NOT NULL,
            idempotency_key TEXT NOT NULL UNIQUE,
            payload_json TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            attempts INTEGER NOT NULL DEFAULT 0,
            max_attempts INTEGER NOT NULL DEFAULT 5,
            last_error TEXT,
            next_attempt_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            processed_at TEXT
        )"""
    )


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def enqueue_event(
    conn: Any,
    event_type: str,
    aggregate_type: str,
    aggregate_id: str,
    payload: dict[str, Any],
    idempotency_key: str | None = None,
) -> str:
    """Enqueue an outbox event idempotently inside the caller's DB transaction."""
    ensure_outbox_table(conn)
    idem_key = idempotency_key or f"{event_type}:{aggregate_type}:{aggregate_id}:{uuid.uuid4().hex[:8]}"
    existing = conn.execute(
        "SELECT id FROM outbox_events WHERE idempotency_key = ?",
        (idem_key,),
    ).fetchone()
    if existing:
        return str(existing["id"] if isinstance(existing, dict) or hasattr(existing, "keys") else existing[0])

    event_id = f"evt-{uuid.uuid4().hex[:12]}"
    now = _now_iso()
    conn.execute(
        """INSERT INTO outbox_events
           (id, event_type, aggregate_type, aggregate_id, idempotency_key, payload_json, status, attempts, max_attempts, next_attempt_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, 5, ?, ?)""",
        (event_id, event_type, aggregate_type, aggregate_id, idem_key, json.dumps(payload), now, now),
    )
    return event_id


def fetch_pending_events(conn: Any, limit: int = 25) -> list[dict[str, Any]]:
    ensure_outbox_table(conn)
    now = _now_iso()
    rows = conn.execute(
        """SELECT * FROM outbox_events
           WHERE status IN ('pending', 'retry') AND next_attempt_at <= ?
           ORDER BY created_at ASC LIMIT ?""",
        (now, int(limit)),
    ).fetchall()
    return [dict(r) for r in rows]


def mark_event_delivered(conn: Any, event_id: str) -> None:
    ensure_outbox_table(conn)
    now = _now_iso()
    conn.execute(
        "UPDATE outbox_events SET status = 'delivered', processed_at = ?, last_error = NULL WHERE id = ?",
        (now, event_id),
    )


def mark_event_failed(conn: Any, event_id: str, error_msg: str) -> str:
    """Increment retry count with exponential backoff; move to dead_letter when exhausted."""
    ensure_outbox_table(conn)
    row = conn.execute(
        "SELECT attempts, max_attempts FROM outbox_events WHERE id = ?",
        (event_id,),
    ).fetchone()
    if not row:
        return "missing"
    attempts = int(row["attempts"]) + 1
    max_attempts = int(row["max_attempts"])
    if attempts >= max_attempts:
        conn.execute(
            "UPDATE outbox_events SET status = 'dead_letter', attempts = ?, last_error = ? WHERE id = ?",
            (attempts, error_msg[:500], event_id),
        )
        return "dead_letter"
    backoff_secs = min(3600, 15 * (2 ** attempts))
    next_try = (datetime.now(timezone.utc) + timedelta(seconds=backoff_secs)).isoformat()
    conn.execute(
        "UPDATE outbox_events SET status = 'retry', attempts = ?, last_error = ?, next_attempt_at = ? WHERE id = ?",
        (attempts, error_msg[:500], next_try, event_id),
    )
    return "retry"
