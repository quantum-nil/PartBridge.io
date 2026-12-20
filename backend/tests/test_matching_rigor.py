"""Unit tests for P0 #04, #05, #09, #10 and P1 #11 matching classification rigor."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from matching import run_matching_engine


def _now_iso(days_ago: float = 0.0) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()


def _base_listing(**overrides):
    row = {
        "id": "lst-test-1",
        "part_id": "prt-test-1",
        "canonical_name": "Deep Groove Ball Bearing 6205-2RS",
        "mpn": "6205-2RS",
        "model": "6205-2RS",
        "manufacturer": "SKF",
        "category": "Bearings",
        "description": "Double rubber sealed ball bearing",
        "aliases": ["6205", "ball bearing"],
        "attributes": {
            "bore_mm": {"value": 25.0, "unit": "mm"},
            "outer_diameter_mm": {"value": 52.0, "unit": "mm"},
            "width_mm": {"value": 15.0, "unit": "mm"},
        },
        "supplier_org_id": "org-sup-1",
        "supplier_name": "Test Bearings Co",
        "cluster": "Hingna MIDC",
        "verification_status": "verified",
        "quantity": 10,
        "unit_price": 450.0,
        "currency": "INR",
        "condition": "new_oem",
        "bin_location": "A1-01",
        "warranty_months": 12,
        "lat": 21.1162,
        "lon": 78.9963,
        "response_reliability": 0.92,
        "status": "active",
        "confirmed_at": _now_iso(0.5),
    }
    row.update(overrides)
    return row


def _base_req(**overrides):
    row = {
        "mpn": "6205-2RS",
        "title": "SKF 6205-2RS bearing",
        "free_text": "Need SKF 6205-2RS bearing 25x52x15 mm",
        "category": "Bearings",
        "manufacturer": "SKF",
        "quantity": 2,
        "condition_pref": "new_oem",
        "lat": 21.1162,
        "lon": 78.9963,
        "specs_json": {"bore_mm": 25, "outer_diameter_mm": 52, "width_mm": 15},
    }
    row.update(overrides)
    return row


def test_exact_match_all_specs_present():
    res = run_matching_engine(_base_req(), [_base_listing()])
    assert res["eligible_count"] == 1
    item = res["ranked"][0]
    assert item["match_type"] == "exact_match"
    assert item["quantity_status"] == "in_stock_full"
    assert item["dimensions"]["identity"]["manufacturer_match"] == "match"
    assert item["dimensions"]["compatibility"]["status"] == "verified_specs"


def test_missing_specs_downgraded_from_exact_match():
    listing = _base_listing(attributes={"bore_mm": {"value": 25.0, "unit": "mm"}})
    res = run_matching_engine(_base_req(), [listing])
    assert res["eligible_count"] == 1
    item = res["ranked"][0]
    assert item["match_type"] == "requires_engineer_review"
    assert item["dimensions"]["compatibility"]["status"] == "incomplete"
    assert any("Incomplete specifications" in w for w in item["explanation"]["warnings"])


def test_conflicting_dimensions_blocked_to_excluded():
    listing = _base_listing(
        attributes={
            "bore_mm": {"value": 30.0, "unit": "mm"},
            "outer_diameter_mm": {"value": 52.0, "unit": "mm"},
            "width_mm": {"value": 15.0, "unit": "mm"},
        }
    )
    res = run_matching_engine(_base_req(), [listing])
    assert res["eligible_count"] == 0
    assert res["excluded_count"] == 1
    assert res["excluded_or_review"][0]["dimensions"]["compatibility"]["status"] == "conflict"


def test_different_manufacturer_not_exact_match():
    listing = _base_listing(manufacturer="NSK")
    res = run_matching_engine(_base_req(manufacturer="SKF"), [listing])
    assert res["eligible_count"] == 1
    item = res["ranked"][0]
    assert item["match_type"] == "possible_alternative"
    assert item["dimensions"]["identity"]["manufacturer_match"] == "mismatch"
    assert any("Different manufacturer" in w for w in item["explanation"]["warnings"])


def test_refurbished_and_aftermarket_not_exact_oem():
    refurb = _base_listing(id="lst-refurb", condition="refurbished")
    after = _base_listing(id="lst-after", condition="aftermarket")
    res = run_matching_engine(_base_req(condition_pref="new_oem"), [refurb, after])
    by_id = {x["listing_id"]: x for x in res["ranked"]}
    assert by_id["lst-refurb"]["match_type"] == "requires_engineer_review"
    assert by_id["lst-refurb"]["dimensions"]["condition"]["status"] == "mismatch"
    assert by_id["lst-after"]["match_type"] == "possible_alternative"
    assert by_id["lst-after"]["dimensions"]["condition"]["status"] == "mismatch"


def test_partial_and_zero_stock_explicit():
    partial = _base_listing(id="lst-part", quantity=2)
    zero = _base_listing(id="lst-zero", quantity=0, status="sold_out")
    res = run_matching_engine(_base_req(quantity=5), [partial, zero])
    assert res["eligible_count"] == 1
    assert res["ranked"][0]["quantity_status"] == "partial_stock"
    assert res["ranked"][0]["shortfall_quantity"] == 3
    assert any("Insufficient stock" in w for w in res["ranked"][0]["explanation"]["warnings"])
    assert res["excluded_count"] == 1
    assert res["excluded_or_review"][0]["quantity_status"] == "out_of_stock"


def test_stale_inventory_penalized_and_flagged():
    fresh = _base_listing(id="lst-fresh", confirmed_at=_now_iso(0.2))
    stale = _base_listing(id="lst-stale", confirmed_at=_now_iso(28.0))
    res = run_matching_engine(_base_req(), [fresh, stale])
    by_id = {x["listing_id"]: x for x in res["ranked"]}
    assert by_id["lst-stale"]["freshness_status"] == "stale"
    assert by_id["lst-stale"]["stock_confidence"] < by_id["lst-fresh"]["stock_confidence"]
    assert by_id["lst-stale"]["dimensions"]["supplier_confirmation"]["confirmed"] is False
