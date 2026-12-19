"""Idempotent seed for enterprise modules (auth password hashes, notifications,
recurring PM templates, task comments, shipments, SaaS subscriptions).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from auth import hash_password
from database import db_session, init_db, utc_now_iso


def _iso_ago(hours: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()


def seed_enterprise_data() -> None:
    init_db()
    with db_session() as conn:
        # 1. Ensure demo users have hashed passwords (demo password: "password123")
        demo_pw_hash = hash_password("password123")
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE password_hash = '' OR password_hash IS NULL",
            (demo_pw_hash,),
        )

        # 2. Notifications
        if conn.execute("SELECT COUNT(*) AS c FROM notifications").fetchone()["c"] == 0:
            notifs = [
                ("ntf-01", "all", "critical", "Production-Stopped Request Active", "req-101 (SKF 6205-2RS) requires immediate sourcing & dispatch approval at MIDC Hingna.", "in_app+email", 0, "request", "req-101", _iso_ago(2)),
                ("ntf-02", "supplier", "warning", "Stale Stock Alert (>14 days)", "Listing lst-06 (Grundfos GRF-MS28) has not been confirmed in 19+ days. Recount required.", "in_app+whatsapp", 0, "inventory_listing", "lst-06", _iso_ago(6)),
                ("ntf-03", "admin", "info", "Supplier KYB Pending Review", "Kalmeshwar Hydraulics & Seals submitted GST details awaiting verification badge.", "in_app", 0, "organisation", "org-sup-3", _iso_ago(14)),
                ("ntf-04", "buyer", "success", "Offer Accepted & Dispatch Ready", "Offer off-203 (Siemens S7-1200 PLC) accepted. Shipment tracking created.", "in_app+email", 1, "offer", "off-203", _iso_ago(20)),
            ]
            for n in notifs:
                conn.execute(
                    "INSERT INTO notifications (id, target_role, severity, title, body, channel, is_read, entity_type, entity_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    n,
                )

        # 3. Recurring PM Task Templates
        if conn.execute("SELECT COUNT(*) AS c FROM recurring_task_templates").fetchone()["c"] == 0:
            templates = [
                ("rec-01", "Weekly Stale Stock Confirmation Sweep", "Verify active listings older than 7 days and update bin counts.", "stock_verification", "high", "Weekly (Mon 08:00)", "FREQ=WEEKLY;BYDAY=MO", "Priya Kulkarni", "Inventory Ops", "MIDC Hingna", 45, 1, _iso_ago(96)),
                ("rec-02", "Monthly Bearing Vibration & Seal Audit", "Inspect critical rotating equipment bearings (6205/6308) and mechanical seals.", "maintenance", "medium", "Monthly (1st Day)", "FREQ=MONTHLY;BYMONTHDAY=1", "Arjun Deshmukh", "Reliability Eng", "MIDC Hingna", 90, 1, _iso_ago(240)),
                ("rec-03", "Bi-Weekly Supplier KYB & SLA Review", "Audit response times, stale flags, and pending supplier verification docs.", "qa_compliance", "medium", "Bi-Weekly (Fri)", "FREQ=WEEKLY;INTERVAL=2;BYDAY=FR", "Rohan Joshi", "Trust & Safety", "Sitabuldi", 30, 1, None),
            ]
            for t in templates:
                conn.execute(
                    """INSERT INTO recurring_task_templates
                       (id, title, description, category, priority, cadence_label, rrule, assignee_name, department, plant_cluster, estimated_mins, is_active, last_triggered_at, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (*t, utc_now_iso()),
                )

        # 4. Task Comments
        if conn.execute("SELECT COUNT(*) AS c FROM task_comments").fetchone()["c"] == 0:
            comments = [
                ("cmt-01", "tsk-01", "Arjun Deshmukh", "buyer", "Confirmed bearing housing bore is 52mm. Waiting for gate pass sign-off to dispatch runner.", _iso_ago(1.5)),
                ("cmt-02", "tsk-01", "Priya Kulkarni", "supplier", "Deccan Bearings Bay R1-B04 has 4 sealed 2RS units boxed and ready at dispatch desk.", _iso_ago(1.0)),
                ("cmt-03", "tsk-04", "Rohan Joshi", "admin", "GSTIN format matches Maharashtra state code 27. Completing warehouse geo-check.", _iso_ago(5.0)),
            ]
            for c in comments:
                conn.execute(
                    "INSERT INTO task_comments (id, task_id, author_name, author_role, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    c,
                )

        # 5. Shipments
        if conn.execute("SELECT COUNT(*) AS c FROM shipments").fetchone()["c"] == 0:
            conn.execute(
                """INSERT INTO shipments (id, offer_id, request_id, carrier, tracking_code, status, eta_hours, notes, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                ("shp-101", "off-203", "req-104", "MIDC Express Cargo", "PB-NGP-48219", "in_transit", 4, "ESD-safe padded crate handed to express courier.", _iso_ago(8), _iso_ago(2)),
            )

        # 6. SaaS Subscriptions
        if conn.execute("SELECT COUNT(*) AS c FROM subscriptions").fetchone()["c"] == 0:
            orgs = conn.execute("SELECT id, type FROM organisations").fetchall()
            for o in orgs:
                tier = "enterprise" if o["type"] == "platform_admin" else ("pro" if o["id"] in ("org-buyer-1", "org-sup-1") else "starter")
                price = 0 if tier == "enterprise" else (4999 if tier == "pro" else 1000)
                lim = 10000 if tier == "enterprise" else (500 if tier == "pro" else 50)
                ai_lim = 50000 if tier == "enterprise" else (2500 if tier == "pro" else 250)
                conn.execute(
                    """INSERT INTO subscriptions (org_id, plan_tier, monthly_price_inr, listing_limit, ai_quota_monthly, ai_used_monthly, status, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, 'active', ?) ON CONFLICT (org_id) DO NOTHING""",
                    (o["id"], tier, price, lim, ai_lim, 42 if tier == "pro" else 14, utc_now_iso()),
                )


if __name__ == "__main__":
    seed_enterprise_data()
    print("Seeded PartBridge enterprise tables successfully.")
