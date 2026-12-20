# PartBridge.io — Multimodal Industrial AI Architecture

> Implemented in `backend/multimodal_ai.py`, complementing `backend/gemini_client.py`, `backend/ai_services.py`, and existing local ONNX/Tesseract vision modules.

## 1. Document & Nameplate Intelligence (`POST /api/ai/document/extract`)
1. Validates file safety (`security_rbac.validate_upload_safety`) and strips prompt-injection markers (`sanitize_untrusted_text`).
2. Runs **deterministic baseline extraction first** (MPN, manufacturer, bore/voltage/power/pressure units, price, quantity) so missing attributes are never fabricated.
3. Optionally augments missing keys with Gemini structured JSON when `GEMINI_API_KEY` is set and `use_gemini=true`.
4. Returns explicit provenance (`source_document`, `page`, `method`, `confidence`) and sets `requires_human_verification: true`.

## 2. Secure Allowlisted Assistant (`POST /api/ai/assistant`, `GET /api/ai/assistant/tools`)
- **Zero arbitrary execution:** No shell, raw SQL, filesystem, or unrestricted network access.
- **Dangerous pattern guard:** Rejects SQLi/shell/SSRF patterns before routing.
- **Strict tool allowlist:** `part_search`, `supplier_recommend`, `rfq_dashboard`, `inventory_risk`, `spend_summary`, `maintenance_analytics`, `propose_po`, `propose_inventory_adjust`.
- **Human-in-the-loop (HITL):** Mutating financial/inventory tools (`propose_po`, `propose_inventory_adjust`) strictly return `proposal_only_awaiting_human_approval` and never auto-execute.
- **RBAC:** Checks `security_rbac.has_permission(actor_role, required_permission)` when enforced.
- **Audit:** Logs every query in `ai_conversation_logs`.

## 3. Deterministic Fallback Contract
Every AI call handles invalid JSON, timeout, quota errors, or missing API keys by falling back to deterministic extraction or read-only internal services without blocking user workflows.
