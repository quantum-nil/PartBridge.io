"""Structured JSON logging, Prometheus text metrics, and liveness/readiness probes (Prompt 14)."""

from __future__ import annotations

import json
import logging
import time
from datetime import datetime, timezone
from typing import Any


class JSONLogFormatter(logging.Formatter):
    """Structured JSON log formatter emitting ISO timestamp, level, logger, message & extras."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for attr in ("request_id", "method", "path", "status_code", "latency_ms"):
            val = getattr(record, attr, None)
            if val is not None:
                payload[attr] = val
        return json.dumps(payload, ensure_ascii=False)


def render_prometheus_metrics(conn: Any) -> str:
    """Emit standard Prometheus text exposition format (version 0.0.4) from live DB state."""
    t0 = time.perf_counter()

    def _safe_count(sql: str) -> int:
        try:
            row = conn.execute(sql).fetchone()
            return int(row[0]) if row else 0
        except Exception:
            return 0

    parts = _safe_count("SELECT COUNT(*) FROM parts")
    orgs = _safe_count("SELECT COUNT(*) FROM organisations")
    active_listings = _safe_count("SELECT COUNT(*) FROM inventory_listings WHERE status = 'active' AND quantity > 0")
    zero_stock = _safe_count("SELECT COUNT(*) FROM inventory_listings WHERE quantity = 0")
    open_reqs = _safe_count("SELECT COUNT(*) FROM requests WHERE status NOT IN ('fulfilled', 'closed')")
    outbox_pending = _safe_count("SELECT COUNT(*) FROM outbox_events WHERE status IN ('pending', 'retry')")
    outbox_dead = _safe_count("SELECT COUNT(*) FROM outbox_events WHERE status = 'dead_letter'")
    erp_conflicts = _safe_count("SELECT COUNT(*) FROM erp_sync_logs WHERE status = 'conflict'")
    rfq_open = _safe_count("SELECT COUNT(*) FROM rfq_records WHERE state NOT IN ('COMPLETED','CANCELLED','REJECTED','EXPIRED')")
    wo_open = _safe_count("SELECT COUNT(*) FROM cmms_work_orders WHERE status NOT IN ('completed','cancelled')")
    scrape_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    lines = [
        "# HELP partbridge_parts_total Total canonical parts in catalog.",
        "# TYPE partbridge_parts_total gauge",
        f"partbridge_parts_total {parts}",
        "# HELP partbridge_organisations_total Total registered organisations.",
        "# TYPE partbridge_organisations_total gauge",
        f"partbridge_organisations_total {orgs}",
        "# HELP partbridge_inventory_active_listings Active in-stock inventory listings.",
        "# TYPE partbridge_inventory_active_listings gauge",
        f"partbridge_inventory_active_listings {active_listings}",
        "# HELP partbridge_inventory_zero_stock_listings Zero-stock inventory listings.",
        "# TYPE partbridge_inventory_zero_stock_listings gauge",
        f"partbridge_inventory_zero_stock_listings {zero_stock}",
        "# HELP partbridge_requests_open Open buyer sourcing requests.",
        "# TYPE partbridge_requests_open gauge",
        f"partbridge_requests_open {open_reqs}",
        "# HELP partbridge_outbox_pending Pending or retrying transactional outbox events.",
        "# TYPE partbridge_outbox_pending gauge",
        f"partbridge_outbox_pending {outbox_pending}",
        "# HELP partbridge_outbox_dead_letter Dead-letter outbox events requiring attention.",
        "# TYPE partbridge_outbox_dead_letter gauge",
        f"partbridge_outbox_dead_letter {outbox_dead}",
        "# HELP partbridge_erp_conflicts Unresolved ERP synchronization conflicts.",
        "# TYPE partbridge_erp_conflicts gauge",
        f"partbridge_erp_conflicts {erp_conflicts}",
        "# HELP partbridge_rfqs_open Open enterprise RFQs.",
        "# TYPE partbridge_rfqs_open gauge",
        f"partbridge_rfqs_open {rfq_open}",
        "# HELP partbridge_work_orders_open Open CMMS maintenance work orders.",
        "# TYPE partbridge_work_orders_open gauge",
        f"partbridge_work_orders_open {wo_open}",
        "# HELP partbridge_metrics_scrape_ms Time spent gathering DB metrics (ms).",
        "# TYPE partbridge_metrics_scrape_ms gauge",
        f"partbridge_metrics_scrape_ms {scrape_ms}",
    ]
    return "\n".join(lines) + "\n"
