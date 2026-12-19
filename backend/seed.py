"""Seed realistic, clearly simulated Nagpur industrial cluster data for PartBridge."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

from database import db_session, init_db, log_audit
from matching import parse_free_text_request


def _iso_days_ago(days: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


def _iso_days_ahead(days: float) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def seed_database(force: bool = False) -> bool:
    init_db()
    with db_session() as conn:
        existing = conn.execute("SELECT COUNT(*) as c FROM organisations").fetchone()["c"]
        if existing > 0 and not force:
            return False

        if force:
            for tbl in (
                "audit_events",
                "industrial_tasks",
                "offers",
                "matches",
                "requests",
                "inventory_listings",
                "part_attributes",
                "parts",
                "users",
                "organisations",
            ):
                conn.execute(f"DELETE FROM {tbl}")

        # 1. Organisations (Simulated Nagpur Industrial Cluster)
        orgs = [
            ("org-buyer-1", "Vidarbha Precision Forge Pvt. Ltd.", "buyer_factory", "verified", "Plot C-14, MIDC Hingna Industrial Area, Nagpur", "MIDC Hingna", 21.1162, 78.9963, 0.94, 18, "maintenance@vidarbhaforge.demo", "+91-712-5550101", "27AABCV1234F1Z5"),
            ("org-buyer-2", "Butibori Agro Machinery Ltd.", "buyer_factory", "verified", "Sector D-22, MIDC Butibori, Nagpur", "MIDC Butibori", 20.9288, 78.9834, 0.89, 24, "spares@butiboriagro.demo", "+91-712-5550102", "27AABCB2345G1Z2"),
            ("org-sup-1", "Deccan Bearings & Drives", "supplier_dealer", "verified", "Plot B-8, MIDC Hingna, Nagpur", "MIDC Hingna", 21.1215, 79.0041, 0.96, 14, "sales@deccanbearings.demo", "+91-712-5550201", "27AAACD3456H1Z9"),
            ("org-sup-2", "Central India Electricals & Automation", "supplier_dealer", "verified", "Wadi Industrial Estate, Amravati Rd, Nagpur", "Wadi Estate", 21.1511, 79.0028, 0.88, 28, "desk@cielectricals.demo", "+91-712-5550202", "27AAACC4567J1Z1"),
            ("org-sup-3", "Kalmeshwar Hydraulics & Seals", "supplier_dealer", "pending", "Kalmeshwar MIDC Phase 1, Nagpur", "Kalmeshwar MIDC", 21.2368, 78.9182, 0.78, 42, "orders@kalmeshwarhyd.demo", "+91-712-5550203", "27AAACK5678K1Z4"),
            ("org-rep-1", "Nagpur Rotating Equipment Refurbishers", "repair_shop", "verified", "Kamptee Road Industrial Park, Nagpur", "Kamptee Road", 21.1892, 79.1315, 0.91, 22, "workshop@nagpurrefurb.demo", "+91-712-5550301", "27AAACN6789L1Z8"),
            ("org-admin", "PartBridge Network Operations", "platform_admin", "verified", "Sitabuldi Operations Hub, Nagpur", "Sitabuldi", 21.1458, 79.0882, 1.0, 5, "ops@partbridge.demo", "+91-712-5550001", "27AAACP0001A1Z0"),
        ]
        for o in orgs:
            conn.execute(
                """INSERT INTO organisations
                (id, legal_name, type, verification_status, address, cluster, lat, lon, response_reliability, median_response_mins, contact_email, contact_phone, gst_code, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (*o, _iso_days_ago(60)),
            )

        # 2. Users
        users = [
            ("usr-buyer-1", "Arjun Deshmukh", "arjun@vidarbhaforge.demo", "buyer", "Maintenance Lead", "org-buyer-1", "AD"),
            ("usr-sup-1", "Priya Kulkarni", "priya@deccanbearings.demo", "supplier", "Inventory Manager", "org-sup-1", "PK"),
            ("usr-admin-1", "Rohan Joshi", "rohan@partbridge.demo", "admin", "Network Admin", "org-admin", "RJ"),
        ]
        for u in users:
            conn.execute(
                "INSERT INTO users (id, name, email, role, title, organisation_id, avatar_initials, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (*u, _iso_days_ago(60)),
            )

        # 3. Canonical Parts & Critical Attributes
        parts_data = [
            (
                "part-6205", "Bearings", "Deep Groove Ball Bearing 6205-2RS", "SKF", "6205-2RS", "6205 Series",
                "Double rubber-sealed deep groove ball bearing for electric motors and conveyor rollers.",
                "Siemens 1LA7 / Conveyor Line 2 / General Motors",
                ["ball bearing", "deep groove bearing", "6205", "25x52x15 bearing", "sealed bearing"],
                [("bore_mm", "25", "mm", 1), ("outer_diameter_mm", "52", "mm", 1), ("width_mm", "15", "mm", 1), ("seal_type", "2RS Rubber", "", 0)],
            ),
            (
                "part-6308", "Bearings", "Deep Groove Ball Bearing 6308-2RS", "SKF", "6308-2RS", "6308 Series",
                "Heavy-duty sealed deep groove ball bearing for crusher shafts and large motors.",
                "Jaw Crusher Drive / 15kW Induction Motor",
                ["ball bearing", "heavy bearing", "6308", "40x90x23 bearing"],
                [("bore_mm", "40", "mm", 1), ("outer_diameter_mm", "90", "mm", 1), ("width_mm", "23", "mm", 1)],
            ),
            (
                "part-30207", "Bearings", "Tapered Roller Bearing 30207", "Timken", "30207", "Metric Taper",
                "Single-row tapered roller bearing for gearboxes and heavy radial-axial loads.",
                "Helical Gearbox HG-200 / Axle Hub",
                ["roller bearing", "tapered roller", "30207", "35x72x18.25 bearing"],
                [("bore_mm", "35", "mm", 1), ("outer_diameter_mm", "72", "mm", 1), ("width_mm", "18.25", "mm", 1)],
            ),
            (
                "part-6205-alt", "Bearings", "Deep Groove Ball Bearing 6205-ZZ", "NSK", "6205-ZZ", "6205 Shielded",
                "Metal-shielded 6205 bearing suitable for dry high-speed applications.",
                "Fan Blower / Packaging Drive",
                ["ball bearing", "6205", "shielded bearing", "deep groove"],
                [("bore_mm", "25", "mm", 1), ("outer_diameter_mm", "52", "mm", 1), ("width_mm", "15", "mm", 1), ("seal_type", "ZZ Metal Shield", "", 0)],
            ),
            (
                "part-seal-28", "Seals & Gaskets", "Cartridge Mechanical Seal 28mm SiC/SiC", "Grundfos", "GRF-MS28", "CRN-28",
                "Balanced silicon-carbide mechanical shaft seal for vertical multistage pumps.",
                "Grundfos CRN 32 / Boiler Feed Pump",
                ["mechanical seal", "shaft seal", "pump seal", "28mm seal", "lip seal"],
                [("shaft_mm", "28", "mm", 1), ("pressure_bar", "25", "bar", 1), ("material", "SiC/SiC Viton", "", 0)],
            ),
            (
                "part-motor-5kw", "Motors & Drives", "3-Phase Induction Motor 5.5 kW 415V", "Siemens", "1LE1001-1CB23", "1LE1 IE2",
                "Foot-mounted B3 squirrel-cage induction motor, 1450 RPM, IP55 enclosure.",
                "Cooling Tower Pump / Conveyor Drive 4",
                ["induction motor", "electric motor", "3-phase motor", "5.5kw motor", "7.5hp motor"],
                [("power_kw", "5.5", "kW", 1), ("voltage_v", "415", "V", 1), ("speed_rpm", "1450", "RPM", 0)],
            ),
            (
                "part-contactor", "Electrical & Automation", "Power Contactor AF16-30-10 (24-60V Coil)", "ABB", "AF16-30-10", "AF16 Series",
                "3-pole 16A AC-3 industrial contactor with integrated surge suppression.",
                "Control Panel MCC-3 / Motor Starter",
                ["contactor", "magnetic contactor", "abb contactor", "16a contactor"],
                [("voltage_v", "415", "V", 1), ("current_a", "16", "A", 1)],
            ),
            (
                "part-plc", "Electrical & Automation", "SIMATIC S7-1200 CPU 1214C DC/DC/DC", "Siemens", "6ES7214-1AG40-0XB0", "CPU 1214C",
                "Compact industrial PLC controller with 14 DI / 10 DO / 2 AI integrated.",
                "Automated Packaging Cell / Line 1 PLC",
                ["plc", "cpu module", "s7-1200", "1214c", "siemens plc"],
                [("voltage_v", "24", "V", 1), ("io_count", "26", "channels", 0)],
            ),
            (
                "part-vbelt", "Belts & Transmission", "Hi-Power II V-Belt B-52", "Gates", "B-52", "Section B",
                "Classical wrapped B-section drive belt for industrial HVAC and compressor pulleys.",
                "Air Compressor AC-12 / Blower Unit",
                ["v-belt", "vee belt", "drive belt", "fan belt", "b52"],
                [("length_mm", "1397", "mm", 1), ("width_mm", "17", "mm", 1)],
            ),
            (
                "part-valve", "Pneumatics & Valves", "5/2 Solenoid Valve VUVG-L14-M52", "Festo", "VUVG-L14-M52", "VUVG Series",
                "Inline pneumatic directional control valve, 24V DC coil, G1/8 ports.",
                "Pick & Place Actuator / Press Guard",
                ["solenoid valve", "5/2 valve", "pneumatic valve", "festo valve"],
                [("voltage_v", "24", "V", 1), ("pressure_bar", "8", "bar", 1)],
            ),
            (
                "part-pump-hyd", "Hydraulics", "External Gear Hydraulic Pump AZPF-11", "Bosch Rexroth", "RXR-AZPF11", "AZPF",
                "High-pressure aluminum gear pump for hydraulic power packs, 250 bar rated.",
                "Hydraulic Press HP-40 / Power Pack 2",
                ["hydraulic pump", "gear pump", "rexroth pump", "azpf"],
                [("pressure_bar", "250", "bar", 1), ("shaft_mm", "18", "mm", 1)],
            ),
            (
                "part-hose", "Hydraulics", "High-Pressure Hydraulic Hose 1/2\" 280 bar", "Parker", "PRK-451TC-8", "451TC",
                "Abrasion-resistant braided hydraulic hose assembly, 2m length, BSP swivel.",
                "Injection Molding Machine IMM-03",
                ["hydraulic hose", "high pressure hose", "parker hose", "braided hose"],
                [("pressure_bar", "280", "bar", 1), ("bore_mm", "12.7", "mm", 1)],
            ),
            (
                "part-impeller", "Pumps & Impellers", "Closed Centrifugal Pump Impeller 165mm", "Kirloskar", "KRS-IMP-165", "KDS-165",
                "Dynamically balanced cast iron impeller inspected and refurbished.",
                "Effluent Transfer Pump ETP-2",
                ["impeller", "pump impeller", "centrifugal impeller", "kirloskar impeller"],
                [("outer_diameter_mm", "165", "mm", 1), ("bore_mm", "28", "mm", 1)],
            ),
            (
                "part-fan", "Motors & Drives", "Motor Cooling Fan 210mm Polypropylene", "Crompton Greaves", "CG-FAN-210", "Frame 132",
                "Replacement external cooling fan cowl impeller for TEFC industrial motors.",
                "Frame 132M 5.5-7.5kW Motors",
                ["cooling fan", "motor fan", "cowl fan", "crompton fan"],
                [("bore_mm", "38", "mm", 1), ("outer_diameter_mm", "210", "mm", 1)],
            ),
        ]

        for pid, cat, name, mfg, mpn, model, desc, compat, aliases, attrs in parts_data:
            conn.execute(
                """INSERT INTO parts
                (id, category, canonical_name, manufacturer, mpn, model, description, machine_compatibility, aliases_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (pid, cat, name, mfg, mpn, model, desc, compat, json.dumps(aliases), _iso_days_ago(45)),
            )
            for ak, av, au, crit in attrs:
                conn.execute(
                    "INSERT INTO part_attributes (part_id, attribute_key, value, unit, is_critical) VALUES (?, ?, ?, ?, ?)",
                    (pid, ak, av, au, crit),
                )

        # 4. Inventory Listings (16 listings including fresh, aging, stale, zero-stock, refurbished)
        listings_data = [
            ("lst-01", "org-sup-1", "part-6205", 18, 420.0, "new_oem", "active", "R1-B04", 12, 0, _iso_days_ago(0.4), "Sealed factory carton, batch verified."),
            ("lst-02", "org-sup-2", "part-6205", 6, 445.0, "new_oem", "active", "E2-A11", 12, 0, _iso_days_ago(2.1), "Ready for same-day pickup."),
            ("lst-03", "org-rep-1", "part-6205-alt", 10, 290.0, "new_aftermarket", "active", "C3-B02", 6, 0, _iso_days_ago(1.0), "Shielded ZZ variant — check dust sealing needs."),
            ("lst-04", "org-sup-1", "part-6308", 8, 1280.0, "new_oem", "active", "R1-C09", 12, 0, _iso_days_ago(0.8), "Heavy-duty stock on shelf."),
            ("lst-05", "org-sup-1", "part-30207", 4, 1590.0, "new_oem", "active", "R2-A03", 12, 0, _iso_days_ago(5.0), "Timken genuine taper set."),
            ("lst-06", "org-sup-3", "part-seal-28", 3, 6450.0, "new_oem", "active", "H1-S02", 6, 0, _iso_days_ago(19.5), "Aging count — please re-confirm before dispatch."),  # STALE
            ("lst-07", "org-rep-1", "part-seal-28", 2, 4100.0, "refurbished", "active", "W1-R05", 3, 0, _iso_days_ago(1.3), "Lapped & pressure tested to 25 bar."),
            ("lst-08", "org-sup-2", "part-motor-5kw", 2, 24800.0, "new_oem", "active", "M1-FLOOR", 24, 0, _iso_days_ago(0.6), "IE2 efficiency, test certificate included."),
            ("lst-09", "org-sup-2", "part-contactor", 14, 1650.0, "new_oem", "active", "E1-D08", 12, 0, _iso_days_ago(1.5), "DIN-rail mount, boxed."),
            ("lst-10", "org-sup-2", "part-plc", 1, 31500.0, "new_oem", "active", "E4-LOCK", 12, 0, _iso_days_ago(3.2), "Single spare unit, firmware v4.5."),
            ("lst-11", "org-sup-1", "part-vbelt", 25, 340.0, "new_oem", "active", "B1-RACK", 6, 0, _iso_days_ago(0.9), "Matched pair sets available."),
            ("lst-12", "org-sup-3", "part-valve", 5, 4200.0, "new_oem", "active", "P2-V01", 12, 0, _iso_days_ago(8.5), "24V DC coil included."),
            ("lst-13", "org-sup-3", "part-pump-hyd", 0, 18900.0, "new_oem", "sold_out", "H2-P03", 12, 0, _iso_days_ago(1.2), "Sold out this morning; restock ETA 4 days."),  # ZERO STOCK
            ("lst-14", "org-sup-3", "part-hose", 12, 2150.0, "new_oem", "active", "H3-REEL", 6, 0, _iso_days_ago(4.1), "Crimped with BSP swivel fittings."),
            ("lst-15", "org-rep-1", "part-impeller", 3, 5200.0, "reusable_inspected", "active", "W2-IMP", 6, 0, _iso_days_ago(2.0), "Dynamically balanced & ultrasonic tested."),
            ("lst-16", "org-rep-1", "part-fan", 9, 480.0, "new_aftermarket", "active", "W1-F07", 6, 0, _iso_days_ago(26.0), "Last counted nearly a month ago."),  # STALE
        ]

        for lid, sup, pid, qty, price, cond, status, bin_loc, warr, priv, conf, notes in listings_data:
            conn.execute(
                """INSERT INTO inventory_listings
                (id, supplier_org_id, part_id, quantity, unit_price, currency, condition, status, bin_location, warranty_months, is_private, confirmed_at, updated_at, notes)
                VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?, ?)""",
                (lid, sup, pid, qty, price, cond, status, bin_loc, warr, priv, conf, conf, notes),
            )

        # 5. Buyer Requests
        reqs_seed = [
            (
                "req-101", "org-buyer-1", "usr-buyer-1", "part-6205",
                "Urgent SKF 6205-2RS Bearing for Conveyor Line 2",
                "Bearings", "6205-2RS", "SKF",
                "Conveyor Line 2 stopped due to seized drive bearing. Need 4 pcs SKF 6205-2RS deep groove ball bearing 25x52x15 mm urgently today.",
                {"bore_mm": 25, "outer_diameter_mm": 52, "width_mm": 15},
                4, "production_stopped", "new_oem", "MIDC Hingna", 21.1162, 78.9963, _iso_days_ahead(0.5), "enquired", 0.3,
            ),
            (
                "req-102", "org-buyer-1", "usr-buyer-1", "part-seal-28",
                "Grundfos Mechanical Shaft Seal 28mm (Boiler Feed)",
                "Seals & Gaskets", "GRF-MS28", "Grundfos",
                "Looking for replacement mechanical shaft seal 28mm rated 25 bar for vertical multistage boiler feed pump.",
                {"shaft_mm": 28, "pressure_bar": 25},
                1, "high", "any", "MIDC Hingna", 21.1162, 78.9963, _iso_days_ahead(2), "matched", 1.1,
            ),
            (
                "req-103", "org-buyer-2", "usr-buyer-1", "part-motor-5kw",
                "5.5 kW 415V 3-Phase Induction Motor",
                "Motors & Drives", "1LE1001-1CB23", "Siemens",
                "Need 1 Siemens 5.5 kW (7.5 HP) 415V 1450 RPM induction motor for cooling tower pump.",
                {"power_kw": 5.5, "voltage_v": 415},
                1, "high", "new_oem", "MIDC Butibori", 20.9288, 78.9834, _iso_days_ahead(3), "open", 2.0,
            ),
            (
                "req-104", "org-buyer-1", "usr-buyer-1", "part-plc",
                "Siemens S7-1200 CPU 1214C Replacement PLC",
                "Electrical & Automation", "6ES7214-1AG40-0XB0", "Siemens",
                "Packaging cell PLC fault. Need 1 unit 24V CPU 1214C DC/DC/DC ASAP.",
                {"voltage_v": 24},
                1, "high", "new_oem", "MIDC Hingna", 21.1162, 78.9963, _iso_days_ahead(1.5), "progressing", 3.2,
            ),
            (
                "req-105", "org-buyer-2", "usr-buyer-1", "part-vbelt",
                "Gates B-52 V-Belts for Air Compressor",
                "Belts & Transmission", "B-52", "Gates",
                "Routine preventive maintenance kit requires 6 pcs Gates B-52 drive belt.",
                {},
                6, "medium", "any", "MIDC Butibori", 20.9288, 78.9834, _iso_days_ahead(7), "open", 4.0,
            ),
        ]

        for rid, borg, uby, pid, title, cat, mpn, mfg, ftext, specs, qty, urg, cpref, clus, lat, lon, nby, st, days_ago in reqs_seed:
            extracted = parse_free_text_request(ftext, {**specs, "category": cat, "manufacturer": mfg, "mpn": mpn, "quantity": qty})
            ts = _iso_days_ago(days_ago)
            conn.execute(
                """INSERT INTO requests
                (id, buyer_org_id, created_by, part_id, title, category, mpn, manufacturer, free_text, specs_json, extracted_json, missing_fields_json, quantity, urgency, condition_pref, delivery_cluster, lat, lon, needed_by, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    rid, borg, uby, pid, title, cat, mpn, mfg, ftext,
                    json.dumps(specs), json.dumps(extracted), json.dumps(extracted["missing_critical_fields"]),
                    qty, urg, cpref, clus, lat, lon, nby, st, ts, ts,
                ),
            )

        # 6. Offers
        offers_seed = [
            ("off-201", "req-101", "lst-01", "org-sup-1", 4, 415.0, 2, "In stock at MIDC Hingna Bay R1-B04. Dispatch ready in 90 minutes.", "", "quoted", 0.25),
            ("off-202", "req-101", "lst-02", "org-sup-2", 4, 445.0, 4, "Can arrange courier by 6 PM today.", "", "enquiry_sent", 0.2),
            ("off-203", "req-104", "lst-10", "org-sup-2", 1, 31200.0, 6, "Confirmed genuine sealed box with warranty invoice.", "Approved by Plant Lead — dispatch scheduled.", "accepted", 1.8),
        ]
        for oid, rid, lid, sup, qty, price, lt, msg, bnote, st, d_ago in offers_seed:
            ts = _iso_days_ago(d_ago)
            conn.execute(
                """INSERT INTO offers
                (id, request_id, listing_id, supplier_org_id, quantity_offered, price_optional, currency, lead_time_hours, message, buyer_note, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?)""",
                (oid, rid, lid, sup, qty, price, lt, msg, bnote, st, ts, ts),
            )

        # 7. Industrial Tasks (Large-Scale To-Do & Workflow Management)
        tasks_seed = [
            (
                "tsk-01", "Approve dispatch quote for SKF 6205-2RS (Line 2 Stoppage)",
                "Review Deccan Bearings offer off-201 (₹415/pc, 2h lead time) and issue PO to restart Conveyor Line 2.",
                "procurement", "critical", "in_progress", "Arjun Deshmukh", "buyer", "Maintenance", "MIDC Hingna", "req-101", "lst-01",
                [{"id": "c1", "text": "Verify batch seal code (2RS rubber)", "done": True}, {"id": "c2", "text": "Confirm GST invoice & gate pass", "done": False}, {"id": "c3", "text": "Schedule runner pickup from R1-B04", "done": False}],
                ["line-2", "downtime", "urgent-po"], 0.2, 20,
            ),
            (
                "tsk-02", "Engineering sign-off on 6205-ZZ alternative bearing",
                "Confirm whether metal-shielded NSK 6205-ZZ is acceptable as emergency backup for wet conveyor zone.",
                "engineering_review", "high", "todo", "S. Patil", "buyer", "Reliability Eng", "MIDC Hingna", "req-101", "lst-03",
                [{"id": "c1", "text": "Check washdown ingress protection", "done": False}, {"id": "c2", "text": "Record approval in audit log", "done": False}],
                ["compatibility", "engineer-signoff"], 0.6, 30,
            ),
            (
                "tsk-03", "Re-confirm stale Grundfos seal count (19 days old)",
                "Kalmeshwar Hydraulics listing lst-06 has crossed freshness threshold. Call store manager to verify 3 units on shelf.",
                "stock_verification", "high", "todo", "Priya Kulkarni", "supplier", "Inventory Ops", "Kalmeshwar MIDC", "req-102", "lst-06",
                [{"id": "c1", "text": "Physical shelf scan at H1-S02", "done": False}, {"id": "c2", "text": "Click Confirm Stock in PartBridge", "done": False}],
                ["freshness", "stale-alert"], 0.8, 15,
            ),
            (
                "tsk-04", "Verify GST & trade license for Kalmeshwar Hydraulics",
                "Pending supplier org-sup-3 submitted onboarding docs. Complete KYB verification before granting verified badge.",
                "supplier_onboarding", "medium", "review", "Rohan Joshi", "admin", "Trust & Safety", "Sitabuldi", None, None,
                [{"id": "c1", "text": "Validate GST 27AAACK5678K1Z4", "done": True}, {"id": "c2", "text": "Verify warehouse address coordinates", "done": True}, {"id": "c3", "text": "Approve verified status", "done": False}],
                ["kyb", "compliance"], 1.5, 25,
            ),
            (
                "tsk-05", "Coordinate courier for S7-1200 PLC CPU 1214C",
                "Offer off-203 accepted. Pack ESD-safe container and dispatch from Wadi Estate to MIDC Hingna.",
                "logistics", "high", "in_progress", "Priya Kulkarni", "supplier", "Dispatch", "Wadi Estate", "req-104", "lst-10",
                [{"id": "c1", "text": "ESD pouch seal & serial capture", "done": True}, {"id": "c2", "text": "Handover to express courier", "done": False}],
                ["esd", "dispatch"], 0.4, 40,
            ),
            (
                "tsk-06", "Import Q4 refurbished impeller CSV catalogue",
                "Standardize column headers and validate shaft/bore units before publishing 18 new repair-shop listings.",
                "stock_verification", "medium", "todo", "Priya Kulkarni", "supplier", "Catalog Ops", "Kamptee Road", None, "lst-15",
                [{"id": "c1", "text": "Download PartBridge CSV template", "done": True}, {"id": "c2", "text": "Validate critical outer_diameter_mm", "done": False}],
                ["csv-import", "refurbished"], 3.0, 45,
            ),
            (
                "tsk-07", "Inspect cooling tower motor foundation bolts",
                "Pre-installation check before Siemens 5.5 kW motor arrives at MIDC Butibori.",
                "maintenance", "medium", "todo", "Arjun Deshmukh", "buyer", "Field Ops", "MIDC Butibori", "req-103", "lst-08",
                [{"id": "c1", "text": "Measure shaft coupling alignment", "done": False}, {"id": "c2", "text": "Verify 415V isolator lockout", "done": False}],
                ["preventive", "loto"], 2.0, 60,
            ),
            (
                "tsk-08", "Update sold-out Rexroth AZPF-11 restock ETA",
                "Listing lst-13 hit zero quantity. Add confirmed supplier restock date so buyers see accurate availability.",
                "stock_verification", "low", "blocked", "Priya Kulkarni", "supplier", "Inventory Ops", "Kalmeshwar MIDC", None, "lst-13",
                [{"id": "c1", "text": "Confirm shipment tracking with OEM", "done": False}],
                ["restock", "zero-stock"], 4.0, 15,
            ),
            (
                "tsk-09", "Audit Crompton cooling fan stale listing (26 days)",
                "Flagged by automated freshness monitor. Trigger shelf recount or mark listing reserved.",
                "qa_compliance", "medium", "todo", "Rohan Joshi", "admin", "Quality Assurance", "Kamptee Road", None, "lst-16",
                [{"id": "c1", "text": "Send recount alert to workshop", "done": False}],
                ["audit", "freshness"], 1.2, 20,
            ),
            (
                "tsk-10", "Schedule preventive V-belt kit delivery (B-52)",
                "Bundle 6 pcs Gates B-52 into weekly milk-run van to Butibori plant.",
                "logistics", "low", "done", "Arjun Deshmukh", "buyer", "Procurement", "MIDC Butibori", "req-105", "lst-11",
                [{"id": "c1", "text": "Select matched belt batch", "done": True}, {"id": "c2", "text": "Confirm weekly dock slot", "done": True}],
                ["pm-kit", "milk-run"], -0.5, 25,
            ),
            (
                "tsk-11", "Run 8-point hybrid matching QA benchmark",
                "Execute automated test suite from report Section 16.1 and verify zero unsafe matches pass hard filter.",
                "qa_compliance", "high", "done", "Rohan Joshi", "admin", "Platform QA", "Sitabuldi", None, None,
                [{"id": "c1", "text": "Run critical dimension conflict test", "done": True}, {"id": "c2", "text": "Verify AI fallback mode", "done": True}],
                ["benchmark", "safety"], -1.0, 15,
            ),
            (
                "tsk-12", "Prepare safety datasheet pack for refurbished seals",
                "Attach pressure-test certificate (25 bar) to listing lst-07 so maintenance teams can approve faster.",
                "engineering_review", "medium", "in_progress", "S. Patil", "supplier", "Refurb QA", "Kamptee Road", "req-102", "lst-07",
                [{"id": "c1", "text": "Hydro-test video snapshot", "done": True}, {"id": "c2", "text": "Upload test certificate ID", "done": False}],
                ["qc", "pressure-test"], 1.8, 35,
            ),
        ]

        for tid, title, desc, cat, prio, st, aname, arole, dept, cluster, lreq, llst, checklist, tags, due_days, est in tasks_seed:
            created = _iso_days_ago(3.0)
            due = _iso_days_ahead(due_days)
            comp = _iso_days_ago(0.4) if st == "done" else None
            conn.execute(
                """INSERT INTO industrial_tasks
                (id, title, description, category, priority, status, assignee_name, assignee_role, department, plant_cluster, linked_request_id, linked_listing_id, checklist_json, tags_json, due_date, estimated_mins, completed_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    tid, title, desc, cat, prio, st, aname, arole, dept, cluster,
                    lreq, llst, json.dumps(checklist), json.dumps(tags), due, est, comp, created, created,
                ),
            )

        log_audit(conn, "system", "admin", "database", "seed", "initialized_demo_cluster", {
            "organisations": len(orgs),
            "parts": len(parts_data),
            "listings": len(listings_data),
            "requests": len(reqs_seed),
            "tasks": len(tasks_seed),
            "simulated_data": True,
        })

    return True


if __name__ == "__main__":
    created = seed_database(force=True)
    print("Seeded PartBridge database:", created)
