"""Lightweight bounded in-process TTL cache for read-heavy non-sensitive endpoints.

NEVER use this cache for permissions, authentication sessions, tenant-scoped private
financial records, or transactional stock/PO checks.
"""

from __future__ import annotations

import threading
import time
from collections import OrderedDict
from typing import Any, Callable


class BoundedTTLCache:
    """Thread-safe LRU + TTL cache with bounded max_size to prevent unbounded RAM growth."""

    def __init__(self, max_size: int = 256, default_ttl_seconds: float = 30.0) -> None:
        self.max_size = max(1, int(max_size))
        self.default_ttl = max(0.1, float(default_ttl_seconds))
        self._lock = threading.Lock()
        self._store: OrderedDict[str, tuple[float, Any]] = OrderedDict()
        self.hits = 0
        self.misses = 0

    def get(self, key: str) -> Any | None:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                self.misses += 1
                return None
            expires_at, value = entry
            if expires_at <= now:
                self._store.pop(key, None)
                self.misses += 1
                return None
            self._store.move_to_end(key)
            self.hits += 1
            return value

    def set(self, key: str, value: Any, ttl_seconds: float | None = None) -> None:
        ttl = self.default_ttl if ttl_seconds is None else max(0.1, float(ttl_seconds))
        expires_at = time.monotonic() + ttl
        with self._lock:
            if key in self._store:
                self._store.move_to_end(key)
            self._store[key] = (expires_at, value)
            while len(self._store) > self.max_size:
                self._store.popitem(last=False)

    def get_or_compute(self, key: str, fn: Callable[[], Any], ttl_seconds: float | None = None) -> Any:
        cached = self.get(key)
        if cached is not None:
            return cached
        val = fn()
        self.set(key, val, ttl_seconds=ttl_seconds)
        return val

    def invalidate(self, prefix: str = "") -> int:
        with self._lock:
            if not prefix:
                n = len(self._store)
                self._store.clear()
                return n
            keys = [k for k in self._store if k.startswith(prefix)]
            for k in keys:
                self._store.pop(k, None)
            return len(keys)

    def stats(self) -> dict[str, Any]:
        with self._lock:
            total = self.hits + self.misses
            return {
                "size": len(self._store),
                "max_size": self.max_size,
                "hits": self.hits,
                "misses": self.misses,
                "hit_rate": round(self.hits / total, 4) if total > 0 else 0.0,
            }


# Shared read-heavy cache instance (safe for non-sensitive aggregate/reference lookups)
PUBLIC_READ_CACHE = BoundedTTLCache(max_size=128, default_ttl_seconds=15.0)
