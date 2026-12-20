"""Reproducible PartBridge sourcing latency benchmark (P2 #39).

Measures actual in-process parse + 7-stage matching runtime across 50 iterations
on an isolated seeded SQLite database. Manual baseline is NOT measured here —
record any manual comparison separately with human stopwatch timing.

Usage:
    python backend/tests/benchmark_sourcing.py
"""

from __future__ import annotations

import os
import statistics
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import database
from main import _load_enriched_listings
from matching import parse_free_text_request, run_matching_engine
from seed import seed_database


def main() -> None:
    fd, path = tempfile.mkstemp(prefix="pb_bench_", suffix=".db")
    os.close(fd)
    database.DB_PATH = Path(path)
    database.init_db()
    seed_database(force=True)

    with database.db_session() as conn:
        listings = _load_enriched_listings(conn, include_sold=True)

    query_text = "Need 2 pcs SKF 6205-2RS deep groove ball bearing 25x52x15 mm urgently"
    durations_ms: list[float] = []
    for _ in range(50):
        t0 = time.perf_counter()
        parsed = parse_free_text_request(query_text)
        req_row = {
            "mpn": parsed["fields"].get("mpn", {}).get("value", ""),
            "title": "SKF 6205-2RS benchmark",
            "free_text": query_text,
            "category": parsed["fields"].get("category", {}).get("value", ""),
            "manufacturer": parsed["fields"].get("manufacturer", {}).get("value", ""),
            "quantity": 2,
            "condition_pref": "new_oem",
            "lat": 21.1162,
            "lon": 78.9963,
            "extracted_json": parsed,
        }
        run_matching_engine(req_row, listings)
        durations_ms.append((time.perf_counter() - t0) * 1000.0)

    try:
        os.remove(path)
    except OSError:
        pass

    print(f"Listings evaluated: {len(listings)}")
    print(f"Iterations:         {len(durations_ms)}")
    print(f"Median latency:     {statistics.median(durations_ms):.2f} ms")
    print(f"Mean latency:       {statistics.mean(durations_ms):.2f} ms")
    print(f"Min / Max:          {min(durations_ms):.2f} ms / {max(durations_ms):.2f} ms")


if __name__ == "__main__":
    main()
