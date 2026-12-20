"""Reproducible evaluation against labeled OCR/parsing fixtures (P1 #18).

Note: Evaluates deterministic MPN/category/dimension extraction on labeled OCR text
fixtures. Image-level object detection mAP requires a separate labeled photo set.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from matching import parse_free_text_request


def test_labeled_ocr_eval_fixtures():
    fixture_path = Path(__file__).resolve().parent / "fixtures" / "vision_eval_cases.json"
    data = json.loads(fixture_path.read_text(encoding="utf-8"))
    cases = data["cases"]
    assert len(cases) >= 5

    for c in cases:
        parsed = parse_free_text_request(c["ocr_text"])
        fields = parsed["fields"]
        assert fields.get("category", {}).get("value") == c["expected_category"], f"{c['id']} category mismatch"
        if c["expected_mpn"]:
            assert fields.get("mpn", {}).get("value") == c["expected_mpn"], f"{c['id']} MPN mismatch"
        if c["expected_bore_mm"] is not None:
            assert fields.get("bore_mm", {}).get("value") == c["expected_bore_mm"], f"{c['id']} bore_mm mismatch"
