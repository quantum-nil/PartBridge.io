# PartBridge.io — Frontend Performance Report (Prompt 12)

> All sizes are directly measured from `vite build` (`dist/`) on 2026-12-20.

## Production Bundle Breakdown (`vite v6.4.6`, built in `10.37s`)

| Chunk | Size | Gzip | Notes |
|---|---:|---:|---|
| `index-CW7YHng_.js` | **473.78 kB** | **114.83 kB** | Main app shell (down from `1,700.61 kB` pre-split) |
| `EnterpriseHubView-B7ad6Xdc.js` | **22.34 kB** | **6.18 kB** | Lazy-loaded Enterprise Control Tower (`React.lazy` + `Suspense` + `ErrorBoundary`) |
| `react-vendor-IrR6ugIB.js` | 253.84 kB | 78.18 kB | React 19 + ReactDOM vendor chunk |
| `charts-vendor-DT6Hr444.js` | 405.03 kB | 109.10 kB | Recharts / D3 vendor chunk |
| `three-vendor-DK8gu4-b.js` | 580.10 kB | 145.92 kB | Three.js 3D CAD viewer vendor chunk |
| `ocr-vendor-C6xHUsg2.js` | 15.83 kB | 6.83 kB | Tesseract.js wrapper |
| `index-Dle8w4Qc.css` | 82.95 kB | 15.22 kB | Tailwind CSS v4 bundle |

## Test Results
- `npm test` (`node --test tests/*.test.js`): **17/17 PASS** (`216.59 ms`)

## Remaining Optimization Opportunity
- `CadViewer3D.jsx` is statically imported by `Catalog3DBrowser.jsx`, `LandingPage.jsx`, and `LoginPage.jsx` while dynamically imported by Studio `05Feature.jsx`. Converting the static imports to `React.lazy` will allow Vite to move `three-vendor` off the initial route completely.
