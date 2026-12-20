"""Repeatable 100k-Part / 10k-Supplier / 100k-Movement / 5k-RFQ Scale Benchmark (Prompt 15).

Runs entirely inside an isolated TemporaryDirectory so the live database is never modified.
Measures BEFORE vs. AFTER secondary indexing with real EXPLAIN QUERY PLAN and p50/p95/p99 latency.
All generated records are strictly synthetic benchmark fixtures.
"""

from __future__ import annotations

import json
import sqlite3
import tempfile
import time
from pathlib import Path

N_PARTS = 100_000
N_SUPPLIERS = 10_000
N_MOVEMENTS = 100_000
N_RFQS = 5_000


def _measure(conn: sqlite3.Connection, sql: str, params: tuple, iters: int = 30) -> dict[str, object]:
    plan = [r[3] for r in conn.execute(f"EXPLAIN QUERY PLAN {sql}", params).fetchall()]
    lats = []
    for _ in range(iters):
        t0 = time.perf_counter()
        conn.execute(sql, params).fetchall()
        lats.append((time.perf_counter() - t0) * 1000.0)
    lats.sort()
    return {
        "p50_ms": round(lats[len(lats) // 2], 3),
        "p95_ms": round(lats[min(len(lats) - 1, int(len(lats) * 0.95))], 3),
        "p99_ms": round(lats[-1], 3),
        "plan": plan,
    }


def run_benchmark() -> dict[str, object]:
    with tempfile.TemporaryDirectory() as tmp:
        db_path = Path(tmp) / "scale_100k.db"
        conn = sqlite3.connect(str(db_path))
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA synchronous=NORMAL")

        conn.executescript(
            """
            CREATE TABLE parts (id INTEGER PRIMARY KEY, mpn TEXT NOT NULL, manufacturer TEXT NOT NULL, category TEXT NOT NULL, canonical_name TEXT NOT NULL);
            CREATE TABLE suppliers (id INTEGER PRIMARY KEY, org_id TEXT NOT NULL, legal_name TEXT NOT NULL, cluster TEXT NOT NULL, verified INTEGER NOT NULL);
            CREATE TABLE stock_movements (id INTEGER PRIMARY KEY, part_id INTEGER NOT NULL, qty_delta INTEGER NOT NULL, created_at TEXT NOT NULL);
            CREATE TABLE rfqs (id INTEGER PRIMARY KEY, buyer_org_id TEXT NOT NULL, mpn TEXT NOT NULL, state TEXT NOT NULL);
            """
        )

        t_seed = time.perf_counter()
        mfgs = ("SKF", "Grundfos", "Siemens", "Timken", "FAG", "Fenner")
        cats = ("Bearings", "Seals", "Motors", "PLC", "Belts", "Valves")
        clusters = ("MIDC Hingna", "MIDC Butibori", "Wadi Estate", "Kalmeshwar MIDC")

        conn.executemany(
            "INSERT INTO parts (id, mpn, manufacturer, category, canonical_name) VALUES (?, ?, ?, ?, ?)",
            [(i, f"{6000 + (i % 4000)}-{['2RS','ZZ','C3','OPEN'][i % 4]}-{i}", mfgs[i % 6], cats[i % 6], f"Synthetic Part {i}") for i in range(N_PARTS)],
        )
        conn.executemany(
            "INSERT INTO suppliers (id, org_id, legal_name, cluster, verified) VALUES (?, ?, ?, ?, ?)",
            [(i, f"org-sup-{i}", f"Synthetic Supplier {i} Pvt Ltd", clusters[i % 4], 1 if i % 5 != 0 else 0) for i in range(N_SUPPLIERS)],
        )
        conn.executemany(
            "INSERT INTO stock_movements (id, part_id, qty_delta, created_at) VALUES (?, ?, ?, ?)",
            [(i, i % N_PARTS, (i % 10) - 3, f"2026-{(i % 12) + 1:02d}-{(i % 28) + 1:02d}T10:00:00Z") for i in range(N_MOVEMENTS)],
        )
        conn.executemany(
            "INSERT INTO rfqs (id, buyer_org_id, mpn, state) VALUES (?, ?, ?, ?)",
            [(i, f"org-buy-{i % 50}", f"{6000 + (i % 4000)}-2RS-{i % 1000}", ("OPEN", "SUBMITTED", "COMPLETED")[i % 3]) for i in range(N_RFQS)],
        )
        conn.commit()
        seed_s = round(time.perf_counter() - t_seed, 2)

        queries = {
            "exact_mpn": ("SELECT * FROM parts WHERE mpn = ?", ("6205-2RS-50205",)),
            "prefix_mpn": ("SELECT id, mpn FROM parts WHERE mpn LIKE ? LIMIT 20", ("6205-2RS-5%",)),
            "supplier_by_cluster": ("SELECT id, legal_name FROM suppliers WHERE cluster = ? AND verified = 1 LIMIT 20", ("MIDC Hingna",)),
            "movements_by_part": ("SELECT * FROM stock_movements WHERE part_id = ? ORDER BY created_at DESC LIMIT 20", (50205,)),
            "rfqs_by_buyer_state": ("SELECT * FROM rfqs WHERE buyer_org_id = ? AND state = ? LIMIT 20", ("org-buy-7", "OPEN")),
        }

        before = {name: _measure(conn, sql, params) for name, (sql, params) in queries.items()}
        size_before = db_path.stat().st_size

        t_idx = time.perf_counter()
        conn.executescript(
            """
            CREATE INDEX idx_parts_mpn ON parts (mpn);
            CREATE INDEX idx_suppliers_cluster_ver ON suppliers (cluster, verified);
            CREATE INDEX idx_movements_part_ts ON stock_movements (part_id, created_at DESC);
            CREATE INDEX idx_rfqs_buyer_state ON rfqs (buyer_org_id, state);
            ANALYZE;
            """
        )
        idx_s = round(time.perf_counter() - t_idx, 3)

        after = {name: _measure(conn, sql, params) for name, (sql, params) in queries.items()}
        size_after = db_path.stat().st_size
        conn.close()

        return {
            "dataset": {"parts": N_PARTS, "suppliers": N_SUPPLIERS, "stock_movements": N_MOVEMENTS, "rfqs": N_RFQS},
            "seed_seconds": seed_s,
            "index_build_seconds": idx_s,
            "db_bytes_before_idx": size_before,
            "db_bytes_after_idx": size_after,
            "index_overhead_bytes": size_after - size_before,
            "before": before,
            "after": after,
        }


if __name__ == "__main__":
    print(json.dumps(run_benchmark(), indent=2))
