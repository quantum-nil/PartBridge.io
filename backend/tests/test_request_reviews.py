import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import database
import main


def test_supplier_reviews_are_linked_to_requests_and_quotes(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DATABASE_URL", "")
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "reviews.db")
    database.init_db()
    with database.db_session() as conn:
        for org_id, kind in [("buyer", "buyer_factory"), ("seller", "supplier_dealer"), ("shop", "repair_shop")]:
            conn.execute(
                "INSERT INTO organisations (id, legal_name, type, address, lat, lon, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (org_id, org_id, kind, "Nagpur", 21, 79, "now"),
            )
        conn.execute("INSERT INTO parts (id, category, canonical_name, manufacturer, mpn, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                     ("part", "Bearings", "Bearing", "SKF", "6205", "now"))
        conn.execute("INSERT INTO inventory_listings (id, supplier_org_id, part_id, quantity, condition, confirmed_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                     ("listing", "seller", "part", 10, "new_oem", "now", "now"))
        conn.execute("INSERT INTO requests (id, buyer_org_id, part_id, title, free_text, urgency, needed_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                     ("request", "buyer", "part", "Bearing needed", "Need bearing", "high", "tomorrow", "now", "now"))
    main.save_request_review("request", "seller", main.RequestReviewPayload(status="reviewing", note="Checking stock"))
    main.save_request_review("request", "shop", main.RequestReviewPayload(status="declined", note="Unavailable"))
    offer = main.create_offer("request", main.OfferCreate(listing_id="listing", quantity_offered=2, price_optional=100, status="quoted"))
    main.save_request_review("request", "seller", main.RequestReviewPayload(status="quoted", offer_id=offer["id"]))
    reviews = {r["supplier_org_id"]: r for r in main.list_request_reviews()}
    assert len(reviews) == 2
    assert reviews["seller"]["offer_id"] == offer["id"]
    assert reviews["seller"]["buyer_name"] == "buyer"
    assert reviews["shop"]["status"] == "declined"
    main.update_offer(offer["id"], main.OfferPatch(status="quoted", quantity_offered=3))
    assert main.list_offers("")[0]["quantity_offered"] == 3
