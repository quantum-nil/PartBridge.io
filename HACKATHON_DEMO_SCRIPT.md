# PartBridge.io — 90–105 Second Hackathon Demo Script

## 0:00–0:15 · Hook (Landing Page)
- **Show:** Landing page hero (`http://localhost:5173/`).
- **Say:** *"Unplanned industrial downtime costs factories lakhs per hour — not because spare parts don't exist, but because local supplier stock is fragmented and unsearchable. PartBridge turns plain text, MPNs, or part photos into verified, explainable nearby matches."*

## 0:15–0:40 · Photo Scan → Real Persisted RFQ (`AI Scan`)
- **Click:** `AI Scan` → choose plant location (`Hingna MIDC` or `Chakan MIDC, Pune`) → click **Bearing** (clearly labeled `Manual`).
- **Show:** **Inventory-Backed Sellers** strictly separated from **Specialty Directory Suggestions (No Confirmed Stock)**, straight-line distance (`km straight-line`) vs. road ETA.
- **Click:** **Send Enquiry** → point to the real persisted request ID returned by the backend.

## 0:40–1:05 · Explainable Matching Guardrails (`Matches`)
- **Click:** `Matches` → show an exact match alongside a downgraded/excluded candidate.
- **Say:** *"Our 7-stage matching engine separates identity, compatibility, condition, quantity, freshness, and supplier confirmation. Missing specs, manufacturer mismatches, refurbished stock when OEM is required, and partial/zero stock are never hidden behind a high score."*

## 1:05–1:25 · Role-Tailored Quote Lifecycle & Oversight (`Quotes` → `Admin QA`)
- **Show:** Switch role Buyer → Supplier (`Confirm & Quote`) → Buyer (`Accept Offer`) → Admin (`Admin QA`).
- **Say:** *"Each role sees only its own actions — supplier quotes, buyer accepts, and admin oversees verification, audit events, and our 14-point automated QA benchmark."*

## Fallback If External AI (Gemini) Is Unavailable
- If the backend returns quota/timeout/unavailable status, `AI Scan` displays a clear inline message instead of fabricated guesses.
- Use the **Quick-Pick Real Parts** grid to add `Bearing`, `Bolt`, `Gear`, etc. (labeled `Manual`), edit MPN inline if needed, and proceed directly through **Inventory-Backed Sellers → Send Enquiry → Matches → Quotes → Admin QA**.

## 1:25–1:40 · Close (Trust & Verification)
- **Point to:** Footer release badge (`UI <sha> · API v1.0.0 (<sha>)`) and `Synthetic Demo Data` / `Live Workspace` provenance pill.
- **Say:** *"Deployed with release-verified FastAPI + Neon Postgres endpoints, illustrative Three.js 3D models, and 63+ passing automated backend tests."*
