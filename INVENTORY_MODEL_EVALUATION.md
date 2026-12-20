# PartBridge.io — Inventory Model Evaluation (`INVENTORY_MODEL_EVALUATION.md`)

> Evaluates intermittent-demand forecasting models using rolling-origin backtesting (`backend/inventory_intelligence.py:backtest_intermittent_models`).

## Models Compared
1. **Naive Baseline** (last observed period)
2. **Simple Exponential Smoothing (SES)** (`alpha=0.25`)
3. **Croston's Method** (`alpha=0.10`)
4. **Syntetos-Boylan Approximation (SBA)** (`alpha=0.10`, bias-corrected)
5. **Teunter-Syntetos-Babai (TSB)** (`alpha=0.15, beta=0.15`, obsolescence-aware)

## Metrics Reported
- **MAE** (Mean Absolute Error)
- **RMSE** (Root Mean Squared Error)
- **WAPE** (Weighted Absolute Percentage Error, safe for zeros)
- **MASE** (Mean Absolute Scaled Error vs. in-sample naive MAE)
- **Bias** (mean signed error `pred - actual`)

## Honest Evaluation Caveat
- Live seeded SQLite data contains only 5 buyer requests, so automated backtests are currently validated against synthetic intermittent/stable/zero demand series in `test_inventory_intelligence.py`.
- Production model selection (`best_model`) activates automatically per SKU once real monthly consumption accumulates in `stock_movements`.
