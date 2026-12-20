"""Automated SQLite backup, SHA-256 checksum & isolated restore verification script.

For production PostgreSQL, schedule equivalent:
  pg_dump --format=custom --file=partbridge_$(date +%Y%m%d).dump "$DATABASE_URL"
  pg_restore --clean --if-exists --dbname="$RESTORE_DATABASE_URL" partbridge_*.dump
"""

from __future__ import annotations

import hashlib
import sqlite3
import tempfile
from pathlib import Path


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def run_backup_and_verify_restore(db_path: Path) -> dict[str, object]:
    if not db_path.exists():
        raise FileNotFoundError(f"Database not found: {db_path}")

    with tempfile.TemporaryDirectory() as tmp:
        backup_path = Path(tmp) / "partbridge_backup.db"
        restored_path = Path(tmp) / "partbridge_restored.db"

        # 1. Consistent online SQLite backup
        src = sqlite3.connect(str(db_path))
        dst = sqlite3.connect(str(backup_path))
        with dst:
            src.backup(dst)
        src_parts = src.execute("SELECT COUNT(*) FROM parts").fetchone()[0]
        src.close()
        dst.close()

        # 2. Checksum verification
        digest = sha256_file(backup_path)

        # 3. Restore to isolated path and run PRAGMA integrity_check
        restored_path.write_bytes(backup_path.read_bytes())
        assert sha256_file(restored_path) == digest, "Checksum mismatch after restore!"

        chk = sqlite3.connect(str(restored_path))
        integrity = chk.execute("PRAGMA integrity_check").fetchone()[0]
        restored_parts = chk.execute("SELECT COUNT(*) FROM parts").fetchone()[0]
        chk.close()

        assert integrity == "ok", f"Integrity check failed: {integrity}"
        assert restored_parts == src_parts, "Row count mismatch after restore!"

        return {
            "status": "ok",
            "integrity": integrity,
            "source_parts": src_parts,
            "restored_parts": restored_parts,
            "backup_bytes": backup_path.stat().st_size,
            "sha256": digest,
        }


if __name__ == "__main__":
    repo_root = Path(__file__).resolve().parent.parent
    result = run_backup_and_verify_restore(repo_root / "backend" / "partbridge.db")
    print("BACKUP_RESTORE_VERIFIED:", result)
