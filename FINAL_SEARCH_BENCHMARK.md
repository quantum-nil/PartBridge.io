# PartBridge.io — Final Search Benchmark (`FINAL_SEARCH_BENCHMARK.md`)

> Directly measured from `backend/tests/test_industrial_search.py` and `scripts/benchmark_scale_100k.py`.

## 1. Fixed Catalog Fixture Benchmark (11 Queries, `industrial-universal-rrf-v1.0`)
- **Recall@10:** `1.0000`
- **Precision@5:** `1.0000`
- **MRR:** `1.0000`
- **nDCG@10:** `1.0000`
- **Exact MPN Accuracy:** `1.0000`
- **p50 / p95 / p99 Latency:** `0.685 ms` / `1.154 ms` / `1.154 ms`

## 2. Live HTTP Universal Search (`/api/search/universal?q=skf+6205-2RS&limit=5`)
- **p50:** `12.81 ms` · **p95:** `198.22 ms` (first-hit lazy import) · **Throughput:** `37.8 RPS` · **Errors:** `0`

## 3. Synthetic 100k-Part Indexed Lookup (`scripts/benchmark_scale_100k.py`)
- `exact_mpn`: `5.752 ms` → **`0.003 ms`** (`p95: 0.004 ms`)
- `prefix_mpn` (`LIKE`): `5.988 ms` → **`3.859 ms`** (`p95: 3.961 ms`)

## Why Score Is `88 / 100` (Not 95+)
- Fixture has only 8 parts / 11 queries—a large human-labeled industrial corpus (500+ queries across real noisy descriptions) is required for statistically significant IR evaluation.
- Live CLIP-style visual embeddings + `pgvector` HNSW index are not yet deployed on a live Postgres instance.
