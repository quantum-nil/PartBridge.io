"""Intermittent-Demand Forecasting, Inventory Optimization & Supplier Allocation.

Implements standard industrial MRO operations-research algorithms with zero
heavy native dependencies:
- Croston's Method (intermittent spare-parts demand)
- Syntetos-Boylan Approximation (SBA, bias-corrected Croston)
- Teunter-Syntetos-Babai (TSB, obsolescence-aware probability smoothing)
- Criticality-based Safety Stock, Reorder Point (ROP) & EOQ (VED: Vital/Essential/Desirable)
- Multi-criteria constrained supplier allocation optimizer
"""

from __future__ import annotations

import math
from typing import Any

VED_Z_SCORE = {
    "vital": 2.33,      # ~99.0% cycle service level
    "essential": 1.65,  # ~95.0% cycle service level
    "desirable": 1.28,  # ~90.0% cycle service level
}


def croston_forecast(series: list[float], alpha: float = 0.1) -> dict[str, Any]:
    """Classic Croston's method for intermittent demand."""
    clean = [max(0.0, float(x)) for x in series]
    non_zeros = [(i, x) for i, x in enumerate(clean) if x > 0]
    if not non_zeros:
        return {"method": "croston", "forecast_per_period": 0.0, "avg_demand_size": 0.0, "avg_interval": 0.0}

    z_hat = non_zeros[0][1]
    p_hat = float(max(1, non_zeros[0][0] + 1))
    last_idx = non_zeros[0][0]
    for idx, val in non_zeros[1:]:
        interval = max(1, idx - last_idx)
        z_hat = alpha * val + (1.0 - alpha) * z_hat
        p_hat = alpha * interval + (1.0 - alpha) * p_hat
        last_idx = idx

    rate = z_hat / p_hat if p_hat > 0 else 0.0
    return {
        "method": "croston",
        "alpha": alpha,
        "forecast_per_period": round(rate, 4),
        "avg_demand_size": round(z_hat, 4),
        "avg_interval": round(p_hat, 4),
    }


def sba_forecast(series: list[float], alpha: float = 0.1) -> dict[str, Any]:
    """Syntetos-Boylan Approximation (bias-corrected Croston)."""
    base = croston_forecast(series, alpha=alpha)
    corrected = (1.0 - (alpha / 2.0)) * base["forecast_per_period"]
    return {
        **base,
        "method": "sba",
        "forecast_per_period": round(corrected, 4),
    }


def tsb_forecast(series: list[float], alpha: float = 0.15, beta: float = 0.15) -> dict[str, Any]:
    """Teunter-Syntetos-Babai (TSB) obsolescence-aware intermittent demand model."""
    clean = [max(0.0, float(x)) for x in series]
    if not clean or all(x == 0 for x in clean):
        return {"method": "tsb", "alpha": alpha, "beta": beta, "demand_probability": 0.0, "avg_demand_size": 0.0, "forecast_per_period": 0.0}

    first_nz = next(x for x in clean if x > 0)
    z_hat = first_nz
    p_hat = sum(1 for x in clean if x > 0) / len(clean)
    for x in clean:
        occurred = 1.0 if x > 0 else 0.0
        p_hat = beta * occurred + (1.0 - beta) * p_hat
        if occurred:
            z_hat = alpha * x + (1.0 - alpha) * z_hat

    return {
        "method": "tsb",
        "alpha": alpha,
        "beta": beta,
        "demand_probability": round(p_hat, 4),
        "avg_demand_size": round(z_hat, 4),
        "forecast_per_period": round(p_hat * z_hat, 4),
    }


def compute_inventory_policy(
    on_hand: int,
    avg_daily_demand: float,
    std_daily_demand: float,
    lead_time_days: float = 5.0,
    unit_cost: float = 100.0,
    ordering_cost: float = 500.0,
    holding_cost_rate: float = 0.20,
    criticality: str = "essential",
) -> dict[str, Any]:
    """Calculate VED criticality-based Safety Stock, Reorder Point (ROP), and EOQ."""
    crit_key = criticality.lower().strip()
    z = VED_Z_SCORE.get(crit_key, VED_Z_SCORE["essential"])
    d_day = max(0.0, float(avg_daily_demand))
    sigma = max(0.0, float(std_daily_demand))
    lt = max(0.1, float(lead_time_days))

    safety_stock = z * sigma * math.sqrt(lt)
    rop = (d_day * lt) + safety_stock

    annual_demand = d_day * 365.0
    holding_cost_per_unit = max(0.01, float(unit_cost) * max(0.01, float(holding_cost_rate)))
    eoq = math.sqrt((2.0 * annual_demand * max(1.0, float(ordering_cost))) / holding_cost_per_unit) if annual_demand > 0 else 0.0
    eoq_units = max(1, math.ceil(eoq)) if annual_demand > 0 else 0

    rop_units = math.ceil(rop)
    ss_units = math.ceil(safety_stock)
    needs_reorder = int(on_hand) <= rop_units
    days_of_cover = round(int(on_hand) / d_day, 1) if d_day > 0 else None

    risk = (
        "stockout" if int(on_hand) == 0
        else ("critical_low" if int(on_hand) < ss_units else ("reorder_now" if needs_reorder else "healthy"))
    )
    return {
        "criticality": crit_key if crit_key in VED_Z_SCORE else "essential",
        "service_level_z": z,
        "on_hand": int(on_hand),
        "safety_stock": ss_units,
        "reorder_point": rop_units,
        "eoq": eoq_units,
        "recommended_order_qty": max(0, max(eoq_units, rop_units - int(on_hand))) if needs_reorder else 0,
        "days_of_cover": days_of_cover,
        "needs_reorder": needs_reorder,
        "risk_status": risk,
    }


def optimize_supplier_allocation(
    required_qty: int,
    offers: list[dict[str, Any]],
    weights: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Multi-criteria constrained allocation optimizer across supplier offers.

    Normalizes cost, lead time, reliability, and verification status, then computes
    the minimum-score feasible allocation meeting required_qty.
    """
    req_qty = max(1, int(required_qty))
    if not offers:
        return {
            "required_qty": req_qty,
            "allocated_qty": 0,
            "shortfall_qty": req_qty,
            "fully_satisfied": False,
            "estimated_total_cost": 0.0,
            "allocations": [],
        }

    w = weights or {"price": 0.45, "lead_time": 0.25, "reliability": 0.20, "verified": 0.10}
    prices = [float(o["price_optional"]) for o in offers if o.get("price_optional") is not None]
    leads = [float(o.get("lead_time_hours") or 48.0) for o in offers]
    min_p, max_p = (min(prices), max(prices)) if prices else (0.0, 1.0)
    min_l, max_l = (min(leads), max(leads)) if leads else (0.0, 1.0)
    p_span = max(1e-6, max_p - min_p)
    l_span = max(1e-6, max_l - min_l)

    scored = []
    for o in offers:
        p = float(o["price_optional"]) if o.get("price_optional") is not None else max_p
        lt = float(o.get("lead_time_hours") or 48.0)
        rel = max(0.0, min(1.0, float(o.get("response_reliability") or 0.5)))
        ver = 1.0 if o.get("verification_status") == "verified" else 0.0

        # Lower penalty is better (0..1 scale)
        p_norm = (p - min_p) / p_span if prices else 0.5
        l_norm = (lt - min_l) / l_span if leads else 0.5
        penalty = (w["price"] * p_norm) + (w["lead_time"] * l_norm) + (w["reliability"] * (1.0 - rel)) + (w["verified"] * (1.0 - ver))
        scored.append({
            **o,
            "utility_score": round((1.0 - penalty) * 100.0, 2),
            "effective_unit_price": o.get("price_optional"),
        })

    scored.sort(key=lambda x: (-x["utility_score"], x.get("lead_time_hours") or 999))

    remaining = req_qty
    allocations = []
    total_cost = 0.0
    for s in scored:
        if remaining <= 0:
            break
        avail = max(0, int(s.get("quantity_offered") or 0))
        if avail <= 0:
            continue
        take = min(remaining, avail)
        cost = round(float(s["effective_unit_price"]) * take, 2) if s.get("effective_unit_price") is not None else None
        if cost is not None:
            total_cost += cost
        allocations.append({
            "offer_id": s.get("id"),
            "supplier_org_id": s.get("supplier_org_id"),
            "supplier_name": s.get("supplier_name"),
            "allocated_qty": take,
            "lead_time_hours": s.get("lead_time_hours"),
            "unit_price": s.get("effective_unit_price"),
            "line_total": cost,
            "utility_score": s["utility_score"],
        })
        remaining -= take

    allocated = req_qty - remaining
    return {
        "required_qty": req_qty,
        "allocated_qty": allocated,
        "shortfall_qty": remaining,
        "fully_satisfied": remaining == 0,
        "estimated_total_cost": round(total_cost, 2),
        "weights": w,
        "allocations": allocations,
    }
