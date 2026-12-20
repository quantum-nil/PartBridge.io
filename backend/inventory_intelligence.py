"""PartBridge.io Predictive Inventory & Operations-Research Optimization Engine (Prompt 08).

Extends backend/forecasting.py with:
- Configurable ABC classification (Annual Consumption Value Pareto cumulative share)
- Configurable XYZ classification (Coefficient of Variation CV, safe zero/near-zero handling)
- Rolling-origin backtesting comparing Naive, SES, Croston, SBA, and TSB
  reporting real MAE, RMSE, WAPE, MASE, and Forecast Bias
- Joint demand + lead-time uncertainty Safety Stock & ROP:
    SS = Z * sqrt(L * sigma_d^2 + mu_d^2 * sigma_L^2)
- Budget-constrained replenishment optimization respecting MOQ & criticality
- Multi-location inter-warehouse transfer recommendations
"""

from __future__ import annotations

import math
from typing import Any

from forecasting import VED_Z_SCORE, croston_forecast, sba_forecast, tsb_forecast


def abc_classify(
    items: list[dict[str, Any]],
    a_threshold: float = 0.80,
    b_threshold: float = 0.95,
) -> list[dict[str, Any]]:
    """Classify items A/B/C by cumulative Annual Consumption Value (annual_usage * unit_cost)."""
    enriched = []
    for it in items:
        annual_usage = max(0.0, float(it.get("annual_usage") or 0.0))
        unit_cost = max(0.0, float(it.get("unit_cost") or 0.0))
        acv = annual_usage * unit_cost
        enriched.append({**it, "annual_consumption_value": round(acv, 2)})

    enriched.sort(key=lambda x: -x["annual_consumption_value"])
    total_acv = sum(x["annual_consumption_value"] for x in enriched)
    cum = 0.0
    out = []
    for x in enriched:
        share = (x["annual_consumption_value"] / total_acv) if total_acv > 0 else 0.0
        cum += share
        if total_acv == 0 or x["annual_consumption_value"] == 0:
            cls = "C"
        elif cum - share < a_threshold:
            cls = "A"
        elif cum - share < b_threshold:
            cls = "B"
        else:
            cls = "C"
        out.append({
            **x,
            "acv_share_pct": round(share * 100.0, 2),
            "cumulative_share_pct": round(min(100.0, cum * 100.0), 2),
            "abc_class": cls,
        })
    return out


def xyz_classify(
    series: list[float],
    x_threshold: float = 0.5,
    y_threshold: float = 1.0,
) -> dict[str, Any]:
    """Classify demand variability X/Y/Z using Coefficient of Variation (CV = sigma / mu)."""
    clean = [max(0.0, float(v)) for v in series]
    n = len(clean)
    if n == 0 or all(v == 0 for v in clean):
        return {"xyz_class": "Z", "cv": None, "mean": 0.0, "std": 0.0, "zero_pct": 100.0, "pattern": "zero_demand"}

    mean = sum(clean) / n
    variance = sum((v - mean) ** 2 for v in clean) / n
    std = math.sqrt(variance)
    zero_pct = (sum(1 for v in clean if v == 0) / n) * 100.0
    cv = (std / mean) if mean > 1e-9 else None

    if cv is None or cv > y_threshold:
        cls = "Z"
    elif cv <= x_threshold:
        cls = "X"
    else:
        cls = "Y"

    pattern = (
        "intermittent" if zero_pct >= 35.0
        else ("stable" if cls == "X" else ("variable" if cls == "Y" else "erratic"))
    )
    return {
        "xyz_class": cls,
        "cv": round(cv, 4) if cv is not None else None,
        "mean": round(mean, 4),
        "std": round(std, 4),
        "zero_pct": round(zero_pct, 1),
        "pattern": pattern,
    }


def ses_forecast(series: list[float], alpha: float = 0.25) -> float:
    clean = [max(0.0, float(v)) for v in series]
    if not clean:
        return 0.0
    level = clean[0]
    for v in clean[1:]:
        level = alpha * v + (1.0 - alpha) * level
    return round(level, 4)


def _forecast_model_value(name: str, history: list[float]) -> float:
    if name == "naive":
        return float(history[-1]) if history else 0.0
    if name == "ses":
        return ses_forecast(history, alpha=0.25)
    if name == "croston":
        return float(croston_forecast(history, alpha=0.1)["forecast_per_period"])
    if name == "sba":
        return float(sba_forecast(history, alpha=0.1)["forecast_per_period"])
    if name == "tsb":
        return float(tsb_forecast(history, alpha=0.15, beta=0.15)["forecast_per_period"])
    raise ValueError(f"Unknown forecast model '{name}'")


def backtest_intermittent_models(
    series: list[float],
    min_train: int = 4,
) -> dict[str, Any]:
    """Rolling-origin backtest comparing Naive, SES, Croston, SBA, and TSB."""
    clean = [max(0.0, float(v)) for v in series]
    models = ("naive", "ses", "croston", "sba", "tsb")
    if len(clean) <= min_train:
        return {
            "insufficient_history": True,
            "best_model": "tsb" if any(v > 0 for v in clean) else "naive",
            "metrics": {},
            "next_period_forecast": round(sum(clean) / max(1, len(clean)), 4) if clean else 0.0,
        }

    # In-sample naive 1-step MAE denominator for MASE
    naive_diffs = [abs(clean[i] - clean[i - 1]) for i in range(1, len(clean))]
    naive_scale = (sum(naive_diffs) / len(naive_diffs)) if naive_diffs else 0.0

    results: dict[str, dict[str, float | None]] = {}
    for m in models:
        errors = []
        abs_errors = []
        sq_errors = []
        actuals = []
        for t in range(min_train, len(clean)):
            pred = _forecast_model_value(m, clean[:t])
            act = clean[t]
            err = pred - act
            errors.append(err)
            abs_errors.append(abs(err))
            sq_errors.append(err * err)
            actuals.append(act)
        n = len(actuals)
        mae = sum(abs_errors) / n
        rmse = math.sqrt(sum(sq_errors) / n)
        sum_act = sum(actuals)
        wape = (sum(abs_errors) / sum_act) if sum_act > 1e-9 else None
        mase = (mae / naive_scale) if naive_scale > 1e-9 else None
        bias = sum(errors) / n
        results[m] = {
            "mae": round(mae, 4),
            "rmse": round(rmse, 4),
            "wape": round(wape, 4) if wape is not None else None,
            "mase": round(mase, 4) if mase is not None else None,
            "bias": round(bias, 4),
            "next_forecast": round(_forecast_model_value(m, clean), 4),
        }

    best = min(models, key=lambda m: (results[m]["mae"] or 0.0, results[m]["rmse"] or 0.0))
    return {
        "insufficient_history": False,
        "best_model": best,
        "best_forecast": results[best]["next_forecast"],
        "metrics": results,
    }


def compute_uncertain_rop_and_ss(
    on_hand: int,
    reserved: int = 0,
    incoming: int = 0,
    mean_daily_demand: float = 0.0,
    std_daily_demand: float = 0.0,
    mean_lead_time_days: float = 5.0,
    std_lead_time_days: float = 0.0,
    criticality: str = "essential",
    moq: int = 1,
    unit_cost: float = 100.0,
    ordering_cost: float = 500.0,
    holding_cost_rate: float = 0.20,
    is_single_source: bool = False,
) -> dict[str, Any]:
    """Joint demand + lead-time uncertainty Safety Stock, ROP, and MOQ-rounded EOQ."""
    crit = criticality.lower().strip()
    z = VED_Z_SCORE.get(crit, VED_Z_SCORE["essential"])
    if is_single_source and crit != "vital":
        z = max(z, 1.96)  # Protect single-source items at >= 97.5% service level

    mu_d = max(0.0, float(mean_daily_demand))
    sig_d = max(0.0, float(std_daily_demand))
    mu_l = max(0.1, float(mean_lead_time_days))
    sig_l = max(0.0, float(std_lead_time_days))

    variance_lt = (mu_l * (sig_d ** 2)) + ((mu_d ** 2) * (sig_l ** 2))
    safety_stock = z * math.sqrt(max(0.0, variance_lt))
    expected_lt_demand = mu_d * mu_l
    rop = expected_lt_demand + safety_stock

    inventory_position = int(on_hand) - int(reserved) + int(incoming)
    ss_units = math.ceil(safety_stock)
    rop_units = math.ceil(rop)

    annual_d = mu_d * 365.0
    h_cost = max(0.01, float(unit_cost) * max(0.01, float(holding_cost_rate)))
    raw_eoq = math.sqrt((2.0 * annual_d * max(1.0, float(ordering_cost))) / h_cost) if annual_d > 0 else 0.0
    moq_i = max(1, int(moq))
    eoq_units = max(moq_i, math.ceil(raw_eoq)) if annual_d > 0 else 0

    needs_reorder = inventory_position <= rop_units and (annual_d > 0 or crit == "vital")
    rec_qty = 0
    if needs_reorder:
        gap = max(eoq_units, rop_units - inventory_position)
        rec_qty = max(moq_i, math.ceil(gap / moq_i) * moq_i)

    return {
        "inventory_position": inventory_position,
        "criticality": crit if crit in VED_Z_SCORE else "essential",
        "single_source_boost": is_single_source,
        "service_level_z": z,
        "expected_lead_time_demand": round(expected_lt_demand, 2),
        "safety_stock": ss_units,
        "reorder_point": rop_units,
        "eoq": eoq_units,
        "moq": moq_i,
        "needs_reorder": needs_reorder,
        "recommended_order_qty": rec_qty,
        "estimated_order_cost": round(rec_qty * float(unit_cost), 2),
        "explanation": (
            f"Z={z} over LT={mu_l}d (±{sig_l}d), demand={mu_d:.2f}/d (±{sig_d:.2f}/d) "
            f"=> SS={ss_units}, ROP={rop_units}, inv_pos={inventory_position}."
        ),
    }


def optimize_budget_replenishment(
    candidates: list[dict[str, Any]],
    budget_inr: float,
) -> dict[str, Any]:
    """Criticality-weighted greedy knapsack replenishment optimizer under budget limit."""
    crit_weight = {"vital": 3.0, "essential": 1.8, "desirable": 1.0}
    scored = []
    for c in candidates:
        cost = float(c.get("estimated_order_cost") or 0.0)
        qty = int(c.get("recommended_order_qty") or 0)
        if not c.get("needs_reorder") or qty <= 0 or cost <= 0:
            continue
        w = crit_weight.get(str(c.get("criticality") or "essential").lower(), 1.5)
        urgency_ratio = w / max(1.0, cost)
        scored.append({**c, "priority_per_inr": round(urgency_ratio * 10000, 4)})

    scored.sort(key=lambda x: (-crit_weight.get(str(x.get("criticality") or "essential").lower(), 1.0), -x["priority_per_inr"]))
    remaining = max(0.0, float(budget_inr))
    selected = []
    deferred = []
    for item in scored:
        cost = float(item["estimated_order_cost"])
        if cost <= remaining:
            selected.append(item)
            remaining -= cost
        else:
            deferred.append({**item, "defer_reason": "Exceeds remaining replenishment budget"})

    return {
        "budget_inr": round(float(budget_inr), 2),
        "allocated_inr": round(float(budget_inr) - remaining, 2),
        "remaining_budget_inr": round(remaining, 2),
        "selected_count": len(selected),
        "deferred_count": len(deferred),
        "selected": selected,
        "deferred": deferred,
    }


def suggest_inter_warehouse_transfers(listings: list[dict[str, Any]], min_surplus: int = 3) -> list[dict[str, Any]]:
    """Suggest stock transfers from surplus clusters to zero/low-stock clusters for the same MPN."""
    by_mpn: dict[str, list[dict[str, Any]]] = {}
    for l in listings:
        mpn = str(l.get("mpn") or "").strip().upper()
        if mpn:
            by_mpn.setdefault(mpn, []).append(l)

    suggestions = []
    for mpn, group in by_mpn.items():
        if len(group) < 2:
            continue
        surplus = [g for g in group if int(g.get("quantity") or 0) >= min_surplus * 2]
        deficit = [g for g in group if int(g.get("quantity") or 0) <= 1]
        for d in deficit:
            for s in surplus:
                if s.get("cluster") == d.get("cluster") or s.get("id") == d.get("id"):
                    continue
                move_qty = min(max(1, min_surplus - int(d.get("quantity") or 0)), int(s.get("quantity") or 0) // 2)
                if move_qty > 0:
                    suggestions.append({
                        "mpn": mpn,
                        "from_listing_id": s.get("id"),
                        "from_cluster": s.get("cluster"),
                        "to_listing_id": d.get("id"),
                        "to_cluster": d.get("cluster"),
                        "suggested_qty": move_qty,
                        "reason": f"Rebalance surplus ({s.get('quantity')}) to deficit ({d.get('quantity')})",
                    })
                    break
    return suggestions
