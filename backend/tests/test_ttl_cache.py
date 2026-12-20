"""Unit tests for BoundedTTLCache (Prompt 15)."""

from __future__ import annotations

import sys
import time
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from ttl_cache import BoundedTTLCache  # noqa: E402


def test_ttl_expiry_eviction_and_invalidation():
    cache = BoundedTTLCache(max_size=2, default_ttl_seconds=0.15)
    calls = 0

    def compute():
        nonlocal calls
        calls += 1
        return {"v": calls}

    assert cache.get_or_compute("k1", compute) == {"v": 1}
    assert cache.get_or_compute("k1", compute) == {"v": 1}
    assert calls == 1

    # LRU eviction at max_size=2
    cache.set("k2", "v2")
    cache.set("k3", "v3")
    assert cache.get("k1") is None

    # TTL expiry
    time.sleep(0.2)
    assert cache.get("k2") is None

    # Prefix invalidation (separate cache with larger capacity)
    c2 = BoundedTTLCache(max_size=4, default_ttl_seconds=10.0)
    c2.set("geo:a", 1)
    c2.set("geo:b", 2)
    c2.set("other:c", 3)
    assert c2.invalidate("geo:") == 2
    assert c2.get("other:c") == 3
    assert cache.stats()["hit_rate"] > 0


if __name__ == "__main__":
    test_ttl_expiry_eviction_and_invalidation()
    print("PASS: test_ttl_expiry_eviction_and_invalidation")
    print("ALL TTL CACHE TESTS PASSED")
