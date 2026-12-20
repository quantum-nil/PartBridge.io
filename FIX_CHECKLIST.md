# PartBridge.io — Prioritized Fix Checklist

## P1 — High Impact (Recommended Next)
- [ ] **AUD-001:** Collect ≥100 labeled real industrial part photos (overlapping, blurred, multi-part) and run `ml/train_parts_yolo.py` to measure precision, recall, `mAP@50`, and quantity MAE.
- [ ] **AUD-002:** Remove hardcoded `'org-sup-1'` default in `frontend/src/components/InventoryView.jsx:77` and `frontend/src/lib/api.js:69` for live workspaces.
- [ ] **AUD-003:** Replace hardcoded `'org-buyer-1'` / `'usr-buyer-1'` audit/default actors in `backend/enterprise_routes.py:81,132,297,304` and `backend/industrial_routes.py:105,130,311` with `get_optional_user`.

## P2 — Medium Impact
- [ ] **AUD-004:** Verify the `21.6 MB` `ort-wasm-simd-threaded.jsep-*.wasm` stays lazy-loaded only on demo vision scan.
- [ ] **AUD-005:** Run `npm audit` and resolve the 3 high-severity transitive advisories safely.
- [ ] **AUD-006:** Set and verify `PARTBRIDGE_CORS_ORIGINS` in Render backend environment variables.
- [ ] **AUD-007:** Align static vs dynamic import of `CadViewer3D.jsx` to eliminate the Vite chunk warning.
- [ ] **AUD-008:** Replace browser-native `window.confirm` in `PartFinderView.jsx` / `TaskBoardView.jsx` with in-app frosted-glass confirmation modals.
- [ ] **AUD-009:** Record a real timed human manual sourcing baseline (3–5 lookups) to pair with `backend/tests/benchmark_sourcing.py`.

## P3 — Low Impact
- [ ] **AUD-010:** Upgrade `anyio`/`langsmith` when Python 3.16 / pytest 10 compatible releases ship.
- [ ] **AUD-011:** Do a manual QA pass over lower-traffic widgets in `frontend/src/components/studio/features/*`.
- [ ] **AUD-012:** Align `frontend/package.json` version (`1.0.0`) with `backend/main.py` version (`2.0.0`).
