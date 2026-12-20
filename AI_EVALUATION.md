# PartBridge.io — AI Model Evaluation (`AI_EVALUATION.md`)

> Metrics persisted in `ai_eval_events` and served via `GET /api/ai/evaluation/metrics`.

## Tracked Metrics
- `total_events` — total recorded extraction/inference runs
- `human_correction_rate` — fraction of AI/extractor outputs edited by a human reviewer
- `fallback_rate` — fraction of runs served by deterministic fallback (API outage, timeout, or unset key)
- `avg_latency_ms` — measured end-to-end processing latency
- `avg_confidence` — average reported field confidence
- `model_version` — explicit version tag (`multimodal-industrial-ai-v1.0`)

## Existing Evaluation Fixtures
- `backend/tests/test_vision_eval_fixtures.py` + `backend/tests/fixtures/vision_eval_cases.json` — labeled OCR cases.
- `backend/tests/test_multimodal_ai.py` — injection defense, zero-fabrication check, tool allowlist, RBAC, HITL proposal gate, and eval metrics.
- `backend/tests/test_partbridge.py` — prompt-injection redaction & Section 16.1 benchmark.

## Honest Scope Note
- Live CLIP-style image embeddings + `pgvector` HNSW visual retrieval require a dedicated embedding runtime and live PostgreSQL instance with `pgvector` enabled.
- Current image discovery runs via existing local ONNX/Tesseract vision in the browser and Gemini Vision on the backend when `GEMINI_API_KEY` is configured.
