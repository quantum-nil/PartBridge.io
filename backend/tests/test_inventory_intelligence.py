"""Tests for Predictive Inventory & Optimization Engine (Prompt 08)."""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import inventory_intelligence as ii  # noqa: E402


def test_abc_and_xyz_classification():
    items = [
        {"mpn": "A1", "annual_usage": 100, "unit_cost": 1000},  # 100,000
        {"mpn": "B1", "annual_usage": 20, "unit_cost": 500},    # 10,000
        {"mpn": "C1", "annual_usage": 10, "unit_cost": 50},     # 500
    ]
    abc = ii.abc_classify(items)
    cls_map = {x["mpn"]: x["abc_class"] for x in abc}
    assert cls_map["A1"] == "A"
    assert cls_map["C1"] == "C"

    assert ii.xyz_classify([10, 11, 9, 10, 10, 11])["xyz_class"] == "X"
    assert ii.xyz_classify([0, 0, 0, 0, 0, 0])["pattern"] == "zero_demand"
    assert ii.xyz_classify([0, 5, 0, 0, 8, 0, 0, 4])["pattern"] == "intermittent"


def test_rolling_origin_backtest_compares_models():
    series = [0, 3, 0, 0, 4, 0, 2, 0, 0, 5, 0, 3]
    bt = ii.backtest_intermittent_models(series, min_train=4)
    assert bt["insufficient_history"] is False
    assert set(bt["metrics"].keys()) == {"naive", "ses", "croston", "sba", "tsb"}
    assert bt["best_model"] in bt["metrics"]
    assert bt["metrics"]["tsb"]["mae"] >= 0


def test_uncertain_rop_and_lead_time_variability():
    const_lt = ii.compute_uncertain_rop_and_ss(on_hand=3, mean_daily_demand=2.0, std_daily_demand=0.5, mean_lead_time_days=5.0, std_lead_time_days=0.0, criticality="vital")
    var_lt = ii.compute_uncertain_rop_and_ss(on_hand=3, mean_daily_demand=2.0, std_daily_demand=0.5, mean_lead_time_days=5.0, std_lead_time_days=2.5, criticality="vital")
    assert var_lt["safety_stock"] > const_lt["safety_stock"]
    assert var_lt["needs_reorder"] is True
    assert var_lt["recommended_order_qty"] >= var_lt["moq"]


def test_budget_replenishment_and_transfers():
    cands = [
        {"mpn": "V1", "criticality": "vital", "needs_reorder": True, "recommended_order_qty": 2, "estimated_order_cost": 4000},
        {"mpn": "D1", "criticality": "desirable", "needs_reorder": True, "recommended_order_qty": 5, "estimated_order_cost": 4000},
        {"mpn": "E1", "criticality": "essential", "needs_reorder": True, "recommended_order_qty": 3, "estimated_order_cost": 5000},
    ]
    plan = ii.optimize_budget_replenishment(cands, budget_inr=6000)
    assert plan["selected_count"] == 1
    assert plan["selected"][0]["mpn"] == "V1"
    assert plan["deferred_count"] == 2

    transfers = ii.suggest_inter_warehouse_transfers([
        {"id": "l1", "mpn": "6205-2RS", "cluster": "MIDC Hingna", "quantity": 12},
        {"id": "l2", "mpn": "6205-2RS", "cluster": "MIDC Butibori", "quantity": 0},
    ])
    assert len(transfers) == 1
    assert transfers[0]["from_cluster"] == "MIDC Hingna" and transfers[0]["to_cluster"] == "MIDC Butibori"


if __name__ == "__main__":
    for fn in [
        test_abc_and_xyz_classification,
        test_rolling_origin_backtest_compares_models,
        test_uncertain_rop_and_lead_time_variability,
        test_budget_replenishment_and_transfers,
    ]:
        fn()
        print(f"PASS: {fn.__name__}")
    print("ALL INVENTORY INTELLIGENCE TESTS PASSED")
