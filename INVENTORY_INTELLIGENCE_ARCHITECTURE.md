# PartBridge.io — Predictive Inventory Intelligence Architecture

> Implemented in `backend/inventory_intelligence.py` + `backend/forecasting.py`, exposed under `/api/inventory/abc-xyz`, `/api/inventory/backtest`, `/api/inventory/optimize-budget`, `/api/inventory/transfers`, and `/api/inventory/optimization`.

## 1. ABC-XYZ Classification Matrix
- **ABC (Annual Consumption Value):** `annual_usage × unit_cost`, cumulative Pareto share (`A <= 80%`, `B <= 95%`, `C > 95%`, configurable).
- **XYZ (Demand Variability):** Coefficient of Variation `CV = std / mean` (`X <= 0.5`, `Y <= 1.0`, `Z > 1.0` or zero/intermittent demand).

## 2. Joint Demand & Lead-Time Uncertainty
$$\text{Safety Stock} = Z \cdot \sqrt{\mu_L \sigma_d^2 + \mu_d^2 \sigma_L^2}$$
$$\text{ROP} = \mu_d \mu_L + \text{Safety Stock}$$
- VED criticality maps to service-level Z-scores: `vital` (`2.33` / 99%), `essential` (`1.65` / 95%), `desirable` (`1.28` / 90%).
- Single-source protection elevates non-vital items to `Z >= 1.96` (97.5%).
- EOQ and reorder quantities round up to supplier MOQ.

## 3. Budget-Constrained Replenishment & Multi-Location Transfers
- Criticality-weighted greedy knapsack selects highest-priority stockout-risk items within `budget_inr`.
- `suggest_inter_warehouse_transfers()` rebalances surplus clusters to zero/low-stock clusters for the same MPN.
