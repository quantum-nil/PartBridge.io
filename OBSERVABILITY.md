# PartBridge.io — Observability (`OBSERVABILITY.md`)

## Live Endpoints
- `GET /api/health/live` — Liveness probe (`200 {"status": "alive"}`).
- `GET /api/health/ready` — Readiness probe verifying DB query execution (`200` or `503`).
- `GET /metrics` — Standard **Prometheus** text exposition format (`0.0.4`) emitting:
  - `partbridge_parts_total`
  - `partbridge_organisations_total`
  - `partbridge_inventory_active_listings`
  - `partbridge_inventory_zero_stock_listings`
  - `partbridge_requests_open`
  - `partbridge_outbox_pending`
  - `partbridge_outbox_dead_letter`
  - `partbridge_erp_conflicts`
  - `partbridge_rfqs_open`
  - `partbridge_work_orders_open`
  - `partbridge_metrics_scrape_ms`
- `X-Request-ID` & `X-Response-Time-Ms` headers emitted on every HTTP response.

## Structured JSON Logging
`backend/observability.py:JSONLogFormatter` outputs structured JSON records with `ts`, `level`, `logger`, `message`, `request_id`, `method`, `path`, `status_code`, and `latency_ms`.

## Recommended Alert Rules (Prometheus / Grafana)
- `partbridge_outbox_dead_letter > 0` for 5m → Page on-call
- `partbridge_erp_conflicts > 0` → Notify finance/procurement admin
- `rate(http_requests_total{status=~"5.."}[5m]) > 0.02` → Page on-call
- `histogram_quantile(0.95, ...) > 0.3` → High p95 latency warning

## Open Items
- Sentry SDK, OpenTelemetry OTLP exporter, and hosted Grafana dashboards require project DSNs/endpoints in production env.
