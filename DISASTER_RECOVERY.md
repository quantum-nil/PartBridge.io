# PartBridge.io — Disaster Recovery (`DISASTER_RECOVERY.md`)

## Targets
- **RPO (Recovery Point Objective):** `<= 15 minutes` (production Postgres WAL archiving / PITR) or daily snapshot for SQLite dev.
- **RTO (Recovery Time Objective):** `<= 30 minutes` for managed database restore + stateless container restart.

## Verified Local Backup & Restore Exercise (`scripts/backup_restore_verify.py`)
Executed directly against `backend/partbridge.db`:
1. Performs consistent online SQLite backup (`sqlite3.Connection.backup`).
2. Computes SHA-256 checksum of backup artifact.
3. Restores to an isolated temporary database path.
4. Verifies SHA-256 match, `PRAGMA integrity_check == 'ok'`, and exact table row-count parity (`parts`).

## Production PostgreSQL Backup Commands
```bash
pg_dump --format=custom --file=partbridge_$(date +%Y%m%d_%H%M).dump "$DATABASE_URL"
pg_restore --clean --if-exists --dbname="$RESTORE_DATABASE_URL" partbridge_*.dump
```
Store backups encrypted at rest (SSE/KMS) in an isolated bucket with 30-day daily / 12-month monthly retention.
