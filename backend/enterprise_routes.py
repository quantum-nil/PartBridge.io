"""Enterprise & P1/P2 API Router for PartBridge.io:
- JWT Auth & RBAC (/api/auth/*)
- AI Extraction Audit Logs (/api/ai/logs, correction feedback)
- OCR Catalogue Upload (/api/ocr/extract)
- Image-Assisted Discovery (/api/discovery/image)
- File Storage & Attachments (/api/attachments/*)
- Role-Scoped Notifications & Webhook Test (/api/notifications/*)
- Large-Scale Task Ops (pagination, comments, recurring PM templates, workload, SLA escalation, CSV export)
- Logistics & Shipments (/api/shipments/*, /api/offers/{id}/shipment)
- Commercial SaaS Billing & Usage (/api/billing/*)
- Demand Forecast Analytics (/api/analytics/forecast)
"""

from __future__ import annotations

import csv
import io
import json
import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import BaseModel, Field

from ai_services import parse_ocr_catalogue_text, suggest_candidates_from_image_meta
from auth import (
    create_access_token,
    enforce_roles_if_enabled,
    get_optional_user,
    hash_password,
    require_user,
    verify_password,
)
from config import get_integration_readiness
from database import DATABASE_URL, db_session, log_audit, utc_now_iso
from integrations import (
    create_billing_checkout,
    dispatch_alert,
    verify_razorpay_signature,
    verify_stripe_signature,
)
from sso_routes import is_google_sso_required

router = APIRouter()

UPLOAD_DIR = Path(os.environ.get("PARTBRIDGE_UPLOAD_DIR", Path(__file__).parent / "uploads"))
if not DATABASE_URL:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB


def store_local_attachment(name: str, content: bytes) -> None:
    if not DATABASE_URL:
        (UPLOAD_DIR / name).write_bytes(content)


def store_database_attachment(conn: Any, attachment_id: str, content: bytes) -> None:
    if DATABASE_URL:
        conn.execute("INSERT INTO attachment_contents (attachment_id, content) VALUES (?, ?)", (attachment_id, content))


# ---------------------------------------------------------------------------
# Pydantic Models
# ---------------------------------------------------------------------------

class LoginPayload(BaseModel):
    email: str
    password: str


class RegisterPayload(BaseModel):
    name: str
    email: str
    password: str = Field(min_length=6)
    role: str = "buyer"
    organisation_id: str = "org-buyer-1"
    title: str = "Operator"


class OCRPayload(BaseModel):
    raw_text: str


class AICorrectionPayload(BaseModel):
    corrections: dict[str, Any]


class WebhookTestPayload(BaseModel):
    channel: str = "webhook"
    target: str = "ops@partbridge.demo"
    message: str = "PartBridge SLA test alert: production-stopped request requires review."


class TaskCommentCreate(BaseModel):
    author_name: str = "Arjun Deshmukh"
    author_role: str = "buyer"
    body: str = Field(min_length=1, max_length=2000)


class RecurringTaskCreate(BaseModel):
    title: str
    description: str = ""
    category: str = "maintenance"
    priority: str = "medium"
    cadence_label: str = "Weekly (Mon 08:00)"
    rrule: str = "FREQ=WEEKLY;BYDAY=MO"
    assignee_name: str = "Arjun Deshmukh"
    department: str = "Maintenance"
    plant_cluster: str = "MIDC Hingna"
    estimated_mins: int = 45


class ShipmentCreate(BaseModel):
    carrier: str = "MIDC Express Cargo"
    tracking_code: str = ""
    eta_hours: int = 8
    notes: str = ""


class ShipmentPatch(BaseModel):
    status: str
    eta_hours: int | None = None
    notes: str | None = None


class BillingUpgradePayload(BaseModel):
    org_id: str = "org-buyer-1"
    plan_tier: str


# ---------------------------------------------------------------------------
# 1. Authentication & RBAC
# ---------------------------------------------------------------------------

@router.post("/api/auth/login")
def login(payload: LoginPayload):
    if is_google_sso_required():
        raise HTTPException(status_code=403, detail="Password sign-in is disabled. Continue with Google SSO.")
    with db_session() as conn:
        user = conn.execute(
            """SELECT u.*, o.legal_name AS organisation_name, o.cluster, o.verification_status
               FROM users u JOIN organisations o ON u.organisation_id = o.id
               WHERE LOWER(u.email) = LOWER(?)""",
            (payload.email.strip(),),
        ).fetchone()
        if not user or not verify_password(payload.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password")

        token = create_access_token({
            "sub": user["id"],
            "email": user["email"],
            "role": user["role"],
            "org_id": user["organisation_id"],
            "name": user["name"],
        })
        user_dict = dict(user)
        user_dict.pop("password_hash", None)
        log_audit(conn, user["id"], user["role"], "user", user["id"], "auth_login", {"email": user["email"]})
        return {"access_token": token, "token_type": "bearer", "user": user_dict}


@router.post("/api/auth/register")
def register(payload: RegisterPayload):
    if is_google_sso_required():
        raise HTTPException(status_code=403, detail="Password registration is disabled. Continue with Google SSO.")
    if payload.role not in ("buyer", "supplier", "admin"):
        raise HTTPException(status_code=400, detail="Role must be buyer, supplier, or admin")
    uid = f"usr-{uuid.uuid4().hex[:7]}"
    initials = "".join(p[0].upper() for p in payload.name.strip().split()[:2]) or "PB"
    pw_hash = hash_password(payload.password)
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", (payload.email.strip(),)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Email is already registered")
        org = conn.execute("SELECT id FROM organisations WHERE id = ?", (payload.organisation_id,)).fetchone()
        if not org:
            raise HTTPException(status_code=404, detail="Organisation not found")
        conn.execute(
            """INSERT INTO users (id, name, email, role, title, organisation_id, avatar_initials, password_hash, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (uid, payload.name.strip(), payload.email.strip().lower(), payload.role, payload.title, payload.organisation_id, initials, pw_hash, utc_now_iso()),
        )
        token = create_access_token({
            "sub": uid,
            "email": payload.email.strip().lower(),
            "role": payload.role,
            "org_id": payload.organisation_id,
            "name": payload.name.strip(),
        })
        log_audit(conn, uid, payload.role, "user", uid, "auth_register", {"org_id": payload.organisation_id})
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": uid,
                "name": payload.name.strip(),
                "email": payload.email.strip().lower(),
                "role": payload.role,
                "title": payload.title,
                "organisation_id": payload.organisation_id,
                "avatar_initials": initials,
            },
        }


@router.get("/api/auth/me")
def get_me(user: dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        row = conn.execute(
            """SELECT u.id, u.name, u.email, u.role, u.title, u.organisation_id, u.avatar_initials,
                      o.legal_name AS organisation_name, o.cluster, o.verification_status
               FROM users u JOIN organisations o ON u.organisation_id = o.id
               WHERE u.id = ?""",
            (user["sub"],),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found")
        return dict(row)


# ---------------------------------------------------------------------------
# 2. AI Extraction Logs, OCR Catalogue & Image-Assisted Discovery
# ---------------------------------------------------------------------------

@router.get("/api/ai/logs")
def list_ai_logs(limit: int = Query(default=30, le=100)):
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM ai_extraction_logs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["output"] = json.loads(d.pop("output_json", "{}") or "{}")
            d["user_correction"] = json.loads(d.pop("user_correction_json", "{}") or "{}")
            out.append(d)
        return out


@router.patch("/api/ai/logs/{log_id}/correction")
def save_ai_correction(log_id: int, payload: AICorrectionPayload):
    with db_session() as conn:
        row = conn.execute("SELECT id FROM ai_extraction_logs WHERE id = ?", (log_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="AI log not found")
        conn.execute(
            "UPDATE ai_extraction_logs SET user_correction_json = ? WHERE id = ?",
            (json.dumps(payload.corrections), log_id),
        )
        return {"id": log_id, "saved": True}


@router.post("/api/ocr/extract")
def ocr_extract(payload: OCRPayload):
    if not payload.raw_text.strip():
        raise HTTPException(status_code=400, detail="OCR text cannot be empty")
    res = parse_ocr_catalogue_text(payload.raw_text)
    with db_session() as conn:
        log_audit(conn, "usr-sup-1", "supplier", "ocr_catalogue", "draft", "ocr_parsed", {"draft_count": res["draft_count"]})
    return res


@router.post("/api/discovery/image")
async def image_discovery(
    file: UploadFile = File(...),
    hint_text: str = Form(default=""),
):
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 10 MB limit")

    safe_ext = Path(file.filename or "part.png").suffix.lower()
    if safe_ext not in (".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"):
        raise HTTPException(status_code=400, detail="Unsupported image format")

    import base64
    from gemini_client import generate_json
    try:
        vision = generate_json(
            'Identify the visible industrial part. Return JSON with category, name, mpn and readable_text. '
            'Use empty strings for unknown values. Do not invent part numbers.',
            base64.b64encode(content).decode("ascii"),
            file.content_type or "image/jpeg",
        )
    except Exception:
        raise HTTPException(status_code=503, detail="Gemini Vision is unavailable.")

    att_id = f"att-{uuid.uuid4().hex[:8]}"
    stored_name = f"{att_id}{safe_ext}"
    store_local_attachment(stored_name, content)

    # Load inventory for candidate similarity matching
    from main import _load_enriched_listings

    with db_session() as conn:
        conn.execute(
            """INSERT INTO attachments (id, entity_type, entity_id, original_filename, stored_filename, content_type, size_bytes, category, uploaded_by, created_at)
               VALUES (?, 'image_discovery', ?, ?, ?, ?, ?, 'part_photo', 'usr-buyer-1', ?)""",
            (att_id, att_id, file.filename or stored_name, stored_name, file.content_type or "image/jpeg", len(content), utc_now_iso()),
        )
        store_database_attachment(conn, att_id, content)
        listings = _load_enriched_listings(conn, include_sold=False)
        description = " ".join(str(vision.get(k) or "") for k in ("category", "name", "mpn", "readable_text"))
        suggestions = suggest_candidates_from_image_meta(description, hint_text, listings)
        log_audit(conn, "usr-buyer-1", "buyer", "image_discovery", att_id, "image_analyzed", {"category": suggestions["detected_category"]})

    return {"attachment_id": att_id, "preview_url": f"/api/attachments/{att_id}/file", "engine": "gemini", **suggestions}


# ---------------------------------------------------------------------------
# 3. File Storage & Attachments
# ---------------------------------------------------------------------------

@router.get("/api/attachments")
def list_attachments(entity_type: str = Query(default=""), entity_id: str = Query(default="")):
    with db_session() as conn:
        sql = "SELECT * FROM attachments WHERE 1=1"
        params: list[Any] = []
        if entity_type:
            sql += " AND entity_type = ?"
            params.append(entity_type)
        if entity_id:
            sql += " AND entity_id = ?"
            params.append(entity_id)
        sql += " ORDER BY created_at DESC LIMIT 100"
        rows = conn.execute(sql, params).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["download_url"] = f"/api/attachments/{d['id']}/file"
            out.append(d)
        return out


@router.post("/api/attachments")
async def upload_attachment(
    file: UploadFile = File(...),
    entity_type: str = Form(default="organisation"),
    entity_id: str = Form(default="org-sup-3"),
    category: str = Form(default="kyb_document"),
    uploaded_by: str = Form(default="usr-admin-1"),
):
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds 10 MB limit")

    orig = Path(file.filename or "document.bin").name
    safe_ext = re.sub(r"[^.a-zA-Z0-9]", "", Path(orig).suffix.lower()) or ".bin"
    att_id = f"att-{uuid.uuid4().hex[:8]}"
    stored = f"{att_id}{safe_ext}"
    store_local_attachment(stored, content)

    with db_session() as conn:
        conn.execute(
            """INSERT INTO attachments (id, entity_type, entity_id, original_filename, stored_filename, content_type, size_bytes, category, uploaded_by, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (att_id, entity_type, entity_id, orig, stored, file.content_type or "application/octet-stream", len(content), category, uploaded_by, utc_now_iso()),
        )
        store_database_attachment(conn, att_id, content)
        log_audit(conn, uploaded_by, "admin", entity_type, entity_id, "attachment_uploaded", {"filename": orig, "size": len(content)})
    return {
        "id": att_id,
        "original_filename": orig,
        "category": category,
        "size_bytes": len(content),
        "download_url": f"/api/attachments/{att_id}/file",
    }


@router.get("/api/attachments/{attachment_id}/file")
def download_attachment(attachment_id: str):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM attachments WHERE id = ?", (attachment_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Attachment not found")
        if DATABASE_URL:
            stored = conn.execute("SELECT content FROM attachment_contents WHERE attachment_id = ?", (attachment_id,)).fetchone()
            if not stored:
                raise HTTPException(status_code=404, detail="Stored file missing from database")
            return Response(
                content=bytes(stored["content"]),
                media_type=row["content_type"],
                headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(row['original_filename'], safe='')}"},
            )
    path = UPLOAD_DIR / row["stored_filename"]
    if not path.exists():
        raise HTTPException(status_code=404, detail="Stored file missing on disk")
    return FileResponse(str(path), media_type=row["content_type"], filename=row["original_filename"])


# ---------------------------------------------------------------------------
# 4. Persistent Notifications & Webhook Delivery Simulator
# ---------------------------------------------------------------------------

@router.get("/api/notifications")
def list_notifications(role: str = Query(default="all")):
    with db_session() as conn:
        if role == "all":
            rows = conn.execute("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 60").fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM notifications WHERE target_role IN ('all', ?) ORDER BY created_at DESC LIMIT 60",
                (role,),
            ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["is_read"] = bool(d["is_read"])
            out.append(d)
        return out


@router.patch("/api/notifications/{notif_id}/read")
def mark_notification_read(notif_id: str):
    with db_session() as conn:
        conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notif_id,))
    return {"id": notif_id, "is_read": True}


@router.post("/api/notifications/webhook-test")
def send_webhook_test(payload: WebhookTestPayload):
    nid = f"ntf-{uuid.uuid4().hex[:6]}"
    now = utc_now_iso()
    dispatch_result = dispatch_alert(
        channel=payload.channel,
        target=payload.target,
        subject="PartBridge Alert",
        message=payload.message,
    )
    status_label = dispatch_result.get("mode", "simulated")
    with db_session() as conn:
        conn.execute(
            """INSERT INTO notifications (id, target_role, severity, title, body, channel, is_read, entity_type, entity_id, created_at)
               VALUES (?, 'all', 'info', ?, ?, ?, 0, 'webhook', ?, ?)""",
            (nid, f"Alert ({payload.channel.upper()} • {status_label})", f"Target {payload.target}: {payload.message}", payload.channel, nid, now),
        )
        log_audit(conn, "system", "admin", "notification", nid, "alert_dispatched", {"channel": payload.channel, "target": payload.target, "mode": status_label})
    return {
        "id": nid,
        "status": status_label,
        "delivered": dispatch_result.get("delivered", False),
        "reason": dispatch_result.get("reason"),
        "channel": payload.channel,
        "target": payload.target,
        "timestamp": now,
    }


@router.get("/api/system/integrations")
def system_integrations():
    """Returns secret-free readiness matrix showing which .env providers are live vs awaiting_env."""
    return get_integration_readiness()


# ---------------------------------------------------------------------------
# 5. Industrial-Scale Task Operations (Comments, Recurring, Workload, Escalate, CSV, Pagination)
# ---------------------------------------------------------------------------

@router.get("/api/tasks/paged")
def list_tasks_paged(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
    status: str = Query(default=""),
    priority: str = Query(default=""),
    category: str = Query(default=""),
    search: str = Query(default=""),
    sort_by: str = Query(default="priority"),
    sort_dir: str = Query(default="asc"),
):
    allowed_sorts = {
        "priority": "CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END",
        "due_date": "due_date",
        "title": "title",
        "status": "status",
        "created_at": "created_at",
    }
    order_col = allowed_sorts.get(sort_by, allowed_sorts["priority"])
    direction = "DESC" if sort_dir.lower() == "desc" else "ASC"

    where = "WHERE 1=1"
    params: list[Any] = []
    if status:
        where += " AND status = ?"
        params.append(status)
    if priority:
        where += " AND priority = ?"
        params.append(priority)
    if category:
        where += " AND category = ?"
        params.append(category)
    if search:
        like = f"%{search.lower()}%"
        where += " AND (LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(assignee_name) LIKE ?)"
        params.extend([like, like, like])

    with db_session() as conn:
        total = conn.execute(f"SELECT COUNT(*) AS c FROM industrial_tasks {where}", params).fetchone()["c"]
        offset = (page - 1) * page_size
        rows = conn.execute(
            f"SELECT * FROM industrial_tasks {where} ORDER BY {order_col} {direction}, due_date ASC LIMIT ? OFFSET ?",
            [*params, page_size, offset],
        ).fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["checklist"] = json.loads(d.pop("checklist_json", "[]") or "[]")
            d["tags"] = json.loads(d.pop("tags_json", "[]") or "[]")
            items.append(d)

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/api/tasks/workload")
def task_workload():
    with db_session() as conn:
        rows = conn.execute("SELECT assignee_name, status, priority, estimated_mins FROM industrial_tasks").fetchall()
    by_user: dict[str, dict[str, Any]] = {}
    for r in rows:
        name = r["assignee_name"] or "Unassigned"
        slot = by_user.setdefault(name, {
            "assignee_name": name,
            "total": 0,
            "open": 0,
            "done": 0,
            "critical": 0,
            "blocked": 0,
            "remaining_mins": 0,
        })
        slot["total"] += 1
        if r["status"] == "done":
            slot["done"] += 1
        else:
            slot["open"] += 1
            slot["remaining_mins"] += int(r["estimated_mins"] or 30)
        if r["priority"] == "critical" and r["status"] != "done":
            slot["critical"] += 1
        if r["status"] == "blocked":
            slot["blocked"] += 1
    return sorted(by_user.values(), key=lambda x: (-x["open"], x["assignee_name"]))


@router.post("/api/tasks/escalate")
def escalate_overdue_tasks(user: dict[str, Any] | None = Depends(get_optional_user)):
    enforce_roles_if_enabled(user, ("admin", "buyer"))
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    escalated: list[str] = []
    with db_session() as conn:
        rows = conn.execute("SELECT id, title, priority, due_date, assignee_name FROM industrial_tasks WHERE status != 'done'").fetchall()
        for r in rows:
            try:
                due_dt = datetime.fromisoformat(r["due_date"].replace("Z", "+00:00"))
                if due_dt.tzinfo is None:
                    due_dt = due_dt.replace(tzinfo=timezone.utc)
            except Exception:
                continue
            if due_dt < now_dt and r["priority"] != "critical":
                conn.execute("UPDATE industrial_tasks SET priority = 'critical', updated_at = ? WHERE id = ?", (now_iso, r["id"]))
                conn.execute(
                    """INSERT INTO notifications (id, target_role, severity, title, body, channel, is_read, entity_type, entity_id, created_at)
                       VALUES (?, 'all', 'critical', ?, ?, 'in_app+email', 0, 'task', ?, ?)""",
                    (f"ntf-{uuid.uuid4().hex[:6]}", "SLA Escalation Triggered", f"Overdue task '{r['title']}' ({r['assignee_name']}) auto-escalated to CRITICAL.", r["id"], now_iso),
                )
                escalated.append(r["id"])
        log_audit(conn, "system", "admin", "task", "sla_monitor", "sla_escalation_run", {"escalated_count": len(escalated)})
    return {"escalated_count": len(escalated), "escalated_ids": escalated}


@router.get("/api/tasks/export.csv")
def export_tasks_csv():
    with db_session() as conn:
        rows = conn.execute("SELECT id, title, category, priority, status, assignee_name, department, plant_cluster, due_date, estimated_mins FROM industrial_tasks ORDER BY due_date ASC").fetchall()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "title", "category", "priority", "status", "assignee_name", "department", "plant_cluster", "due_date", "estimated_mins"])
    for r in rows:
        writer.writerow([r[k] for k in ("id", "title", "category", "priority", "status", "assignee_name", "department", "plant_cluster", "due_date", "estimated_mins")])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=partbridge-industrial-tasks.csv"},
    )


@router.post("/api/inventory/confirm-stale")
def confirm_all_stale_inventory(max_age_days: float = Query(default=14.0, ge=0)):
    """Bulk-confirm all inventory listings older than `max_age_days` in one audited action."""
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    confirmed_ids: list[str] = []
    with db_session() as conn:
        rows = conn.execute("SELECT id, confirmed_at FROM inventory_listings WHERE status != 'sold_out'").fetchall()
        for r in rows:
            try:
                cdt = datetime.fromisoformat(r["confirmed_at"].replace("Z", "+00:00"))
                if cdt.tzinfo is None:
                    cdt = cdt.replace(tzinfo=timezone.utc)
                age_days = (now_dt - cdt).total_seconds() / 86400.0
            except Exception:
                age_days = 999.0
            if age_days > max_age_days:
                conn.execute(
                    "UPDATE inventory_listings SET confirmed_at = ?, updated_at = ? WHERE id = ?",
                    (now_iso, now_iso, r["id"]),
                )
                confirmed_ids.append(r["id"])
        log_audit(conn, "usr-sup-1", "supplier", "inventory_listing", "bulk_stale", "stale_stock_bulk_confirmed", {
            "count": len(confirmed_ids),
            "max_age_days": max_age_days,
        })
    return {"confirmed_count": len(confirmed_ids), "confirmed_ids": confirmed_ids}


@router.get("/api/inventory/export.csv")
def export_inventory_csv():
    from main import _load_enriched_listings

    with db_session() as conn:
        items = _load_enriched_listings(conn, include_sold=True)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "mpn", "canonical_name", "category", "manufacturer", "supplier_name", "cluster", "quantity", "unit_price", "condition", "status", "bin_location", "freshness_status", "is_private", "confirmed_at"])
    for it in items:
        writer.writerow([
            it.get("id", ""),
            it.get("mpn", ""),
            it.get("canonical_name", ""),
            it.get("category", ""),
            it.get("manufacturer", ""),
            it.get("supplier_name", ""),
            it.get("cluster", ""),
            it.get("quantity", 0),
            it.get("unit_price", ""),
            it.get("condition", ""),
            it.get("status", ""),
            it.get("bin_location", ""),
            it.get("freshness_status", ""),
            bool(it.get("is_private", False)),
            it.get("confirmed_at", ""),
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=partbridge-inventory.csv"},
    )


@router.get("/api/admin/audit/export.csv")
def export_audit_csv():
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, actor_id, actor_role, entity_type, entity_id, action, details_json, timestamp FROM audit_events ORDER BY id DESC LIMIT 1000"
        ).fetchall()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "actor_id", "actor_role", "entity_type", "entity_id", "action", "details_json", "timestamp"])
    for r in rows:
        writer.writerow([r[k] for k in ("id", "actor_id", "actor_role", "entity_type", "entity_id", "action", "details_json", "timestamp")])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=partbridge-audit-log.csv"},
    )


@router.get("/api/requests/export.csv")
def export_requests_csv():
    with db_session() as conn:
        rows = conn.execute(
            """SELECT r.id, r.title, r.category, r.mpn, r.manufacturer, r.quantity, r.urgency, r.status,
                      r.delivery_cluster, r.needed_by, o.legal_name AS buyer_name, r.created_at
               FROM requests r
               JOIN organisations o ON r.buyer_org_id = o.id
               ORDER BY r.created_at DESC"""
        ).fetchall()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "title", "category", "mpn", "manufacturer", "quantity", "urgency", "status", "delivery_cluster", "needed_by", "buyer_name", "created_at"])
    for r in rows:
        writer.writerow([r[k] for k in ("id", "title", "category", "mpn", "manufacturer", "quantity", "urgency", "status", "delivery_cluster", "needed_by", "buyer_name", "created_at")])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=partbridge-requests.csv"},
    )


@router.get("/api/offers/export.csv")
def export_offers_csv():
    with db_session() as conn:
        rows = conn.execute(
            """SELECT off.id, off.request_id, r.title AS request_title, p.mpn, p.canonical_name,
                      so.legal_name AS supplier_name, off.quantity_offered, off.price_optional,
                      off.currency, off.lead_time_hours, off.status, off.updated_at
               FROM offers off
               JOIN requests r ON off.request_id = r.id
               JOIN organisations so ON off.supplier_org_id = so.id
               JOIN inventory_listings l ON off.listing_id = l.id
               JOIN parts p ON l.part_id = p.id
               ORDER BY off.updated_at DESC"""
        ).fetchall()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "request_id", "request_title", "mpn", "canonical_name", "supplier_name", "quantity_offered", "price_optional", "currency", "lead_time_hours", "status", "updated_at"])
    for r in rows:
        writer.writerow([r[k] for k in ("id", "request_id", "request_title", "mpn", "canonical_name", "supplier_name", "quantity_offered", "price_optional", "currency", "lead_time_hours", "status", "updated_at")])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=partbridge-offers.csv"},
    )


@router.get("/api/tasks/recurring")
def list_recurring_templates():
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM recurring_task_templates ORDER BY created_at DESC").fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["is_active"] = bool(d["is_active"])
            out.append(d)
        return out


@router.post("/api/tasks/recurring")
def create_recurring_template(payload: RecurringTaskCreate):
    rid = f"rec-{uuid.uuid4().hex[:6]}"
    now = utc_now_iso()
    with db_session() as conn:
        conn.execute(
            """INSERT INTO recurring_task_templates
               (id, title, description, category, priority, cadence_label, rrule, assignee_name, department, plant_cluster, estimated_mins, is_active, last_triggered_at, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, ?)""",
            (rid, payload.title, payload.description, payload.category, payload.priority, payload.cadence_label, payload.rrule, payload.assignee_name, payload.department, payload.plant_cluster, payload.estimated_mins, now),
        )
        return dict(conn.execute("SELECT * FROM recurring_task_templates WHERE id = ?", (rid,)).fetchone())


@router.post("/api/tasks/recurring/{template_id}/trigger")
def trigger_recurring_template(template_id: str):
    now = utc_now_iso()
    due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    tid = f"tsk-{uuid.uuid4().hex[:6]}"
    with db_session() as conn:
        tpl = conn.execute("SELECT * FROM recurring_task_templates WHERE id = ?", (template_id,)).fetchone()
        if not tpl:
            raise HTTPException(status_code=404, detail="Recurring template not found")
        conn.execute(
            """INSERT INTO industrial_tasks
               (id, title, description, category, priority, status, assignee_name, assignee_role, department, plant_cluster, checklist_json, tags_json, due_date, estimated_mins, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'todo', ?, 'buyer', ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                tid,
                f"[PM] {tpl['title']}",
                tpl["description"],
                tpl["category"],
                tpl["priority"],
                tpl["assignee_name"],
                tpl["department"],
                tpl["plant_cluster"],
                json.dumps([{"id": "c1", "text": "Execute preventive checklist", "done": False}, {"id": "c2", "text": "Sign off completion log", "done": False}]),
                json.dumps(["recurring-pm", tpl["category"]]),
                due,
                tpl["estimated_mins"],
                now,
                now,
            ),
        )
        conn.execute("UPDATE recurring_task_templates SET last_triggered_at = ? WHERE id = ?", (now, template_id))
        log_audit(conn, "system", "admin", "recurring_task", template_id, "recurring_task_triggered", {"created_task_id": tid})
        return {"created_task_id": tid, "template_id": template_id}


@router.get("/api/tasks/{task_id}/comments")
def list_task_comments(task_id: str):
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM task_comments WHERE task_id = ? ORDER BY created_at ASC", (task_id,)).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/tasks/{task_id}/comments")
def add_task_comment(task_id: str, payload: TaskCommentCreate):
    cid = f"cmt-{uuid.uuid4().hex[:6]}"
    now = utc_now_iso()
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM industrial_tasks WHERE id = ?", (task_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Task not found")
        conn.execute(
            "INSERT INTO task_comments (id, task_id, author_name, author_role, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (cid, task_id, payload.author_name, payload.author_role, payload.body, now),
        )
        log_audit(conn, payload.author_name, payload.author_role, "task_comment", cid, "comment_added", {"task_id": task_id})
        return dict(conn.execute("SELECT * FROM task_comments WHERE id = ?", (cid,)).fetchone())


# ---------------------------------------------------------------------------
# 6. Logistics & Shipments
# ---------------------------------------------------------------------------

@router.get("/api/shipments")
def list_shipments():
    with db_session() as conn:
        rows = conn.execute(
            """SELECT s.*, o.price_optional, o.quantity_offered, r.title AS request_title, r.delivery_cluster,
                      so.legal_name AS supplier_name
               FROM shipments s
               JOIN offers o ON s.offer_id = o.id
               JOIN requests r ON s.request_id = r.id
               JOIN organisations so ON o.supplier_org_id = so.id
               ORDER BY s.updated_at DESC"""
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/offers/{offer_id}/shipment")
def create_shipment_for_offer(offer_id: str, payload: ShipmentCreate):
    now = utc_now_iso()
    sid = f"shp-{uuid.uuid4().hex[:6]}"
    tracking = payload.tracking_code.strip() or f"PB-NGP-{uuid.uuid4().hex[:5].upper()}"
    with db_session() as conn:
        off = conn.execute("SELECT * FROM offers WHERE id = ?", (offer_id,)).fetchone()
        if not off:
            raise HTTPException(status_code=404, detail="Offer not found")
        conn.execute(
            """INSERT INTO shipments (id, offer_id, request_id, carrier, tracking_code, status, eta_hours, notes, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, 'picked_up', ?, ?, ?, ?)""",
            (sid, offer_id, off["request_id"], payload.carrier, tracking, payload.eta_hours, payload.notes, now, now),
        )
        log_audit(conn, "usr-sup-1", "supplier", "shipment", sid, "shipment_created", {"tracking": tracking, "offer_id": offer_id})
        return dict(conn.execute("SELECT * FROM shipments WHERE id = ?", (sid,)).fetchone())


@router.patch("/api/shipments/{shipment_id}")
def update_shipment(shipment_id: str, payload: ShipmentPatch):
    valid = ("label_created", "picked_up", "in_transit", "out_for_delivery", "delivered")
    if payload.status not in valid:
        raise HTTPException(status_code=400, detail=f"Status must be one of {valid}")
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM shipments WHERE id = ?", (shipment_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Shipment not found")
        conn.execute(
            "UPDATE shipments SET status = ?, eta_hours = ?, notes = ?, updated_at = ? WHERE id = ?",
            (payload.status, payload.eta_hours if payload.eta_hours is not None else row["eta_hours"], payload.notes if payload.notes is not None else row["notes"], now, shipment_id),
        )
        if payload.status == "delivered":
            conn.execute("UPDATE offers SET status = 'completed', updated_at = ? WHERE id = ?", (now, row["offer_id"]))
            conn.execute("UPDATE requests SET status = 'fulfilled', updated_at = ? WHERE id = ?", (now, row["request_id"]))
        log_audit(conn, "usr-sup-1", "supplier", "shipment", shipment_id, f"shipment_{payload.status}", {})
        return dict(conn.execute("SELECT * FROM shipments WHERE id = ?", (shipment_id,)).fetchone())


# ---------------------------------------------------------------------------
# 7. Commercial SaaS Billing & Usage Metering
# ---------------------------------------------------------------------------

PLAN_CATALOG = {
    "starter": {"price_inr": 1000, "listing_limit": 50, "ai_quota_monthly": 250, "features": ["Exact & hybrid matching", "CSV import", "Basic task board"]},
    "pro": {"price_inr": 4999, "listing_limit": 500, "ai_quota_monthly": 2500, "features": ["Priority SLA escalation", "OCR catalogue parsing", "Image-assisted discovery", "Audit exports"]},
    "enterprise": {"price_inr": 14999, "listing_limit": 10000, "ai_quota_monthly": 50000, "features": ["Multi-plant RBAC & SSO", "PostgreSQL dedicated cluster", "ERP/Webhook integration", "24x7 SLA support"]},
}


@router.get("/api/billing")
def get_billing_overview():
    with db_session() as conn:
        rows = conn.execute(
            """SELECT s.*, o.legal_name, o.type, o.cluster
               FROM subscriptions s JOIN organisations o ON s.org_id = o.id
               ORDER BY s.monthly_price_inr DESC"""
        ).fetchall()
        subs = [dict(r) for r in rows]
        mrr = sum(s["monthly_price_inr"] for s in subs if s["status"] == "active")
    return {
        "plans": PLAN_CATALOG,
        "subscriptions": subs,
        "estimated_mrr_inr": mrr,
        "estimated_arr_inr": mrr * 12,
        "notice": "Simulated billing ledger for commercial SaaS readiness preview.",
    }


@router.post("/api/billing/upgrade")
def upgrade_subscription(
    payload: BillingUpgradePayload,
    user: dict[str, Any] | None = Depends(get_optional_user),
):
    enforce_roles_if_enabled(user, ("admin",))
    if payload.plan_tier not in PLAN_CATALOG:
        raise HTTPException(status_code=400, detail="Unknown plan tier")
    plan = PLAN_CATALOG[payload.plan_tier]
    now = utc_now_iso()
    with db_session() as conn:
        conn.execute(
            """UPDATE subscriptions SET plan_tier = ?, monthly_price_inr = ?, listing_limit = ?, ai_quota_monthly = ?, updated_at = ?
               WHERE org_id = ?""",
            (payload.plan_tier, plan["price_inr"], plan["listing_limit"], plan["ai_quota_monthly"], now, payload.org_id),
        )
        log_audit(conn, "usr-admin-1", "admin", "subscription", payload.org_id, "plan_upgraded", {"plan_tier": payload.plan_tier})
    return {"org_id": payload.org_id, "plan_tier": payload.plan_tier, "updated_at": now}


@router.post("/api/billing/checkout")
def billing_checkout(
    payload: BillingUpgradePayload,
    user: dict[str, Any] | None = Depends(get_optional_user),
):
    enforce_roles_if_enabled(user, ("admin", "buyer", "supplier"))
    if payload.plan_tier not in PLAN_CATALOG:
        raise HTTPException(status_code=400, detail="Unknown plan tier")
    plan = PLAN_CATALOG[payload.plan_tier]
    base_url = os.environ.get("PARTBRIDGE_APP_URL", "http://127.0.0.1:5173").rstrip("/")
    return create_billing_checkout(
        org_id=payload.org_id,
        plan_tier=payload.plan_tier,
        amount_inr=plan["price_inr"],
        success_url=f"{base_url}/?billing=success",
        cancel_url=f"{base_url}/?billing=cancelled",
    )


@router.post("/api/billing/webhook/{provider}")
async def billing_webhook(provider: str, request: Request):
    raw_body = await request.body()
    prov = provider.lower()
    if prov == "stripe":
        secret = os.environ.get("STRIPE_WEBHOOK_SECRET", "").strip()
        sig = request.headers.get("stripe-signature", "")
        if not secret:
            raise HTTPException(status_code=503, detail="STRIPE_WEBHOOK_SECRET not configured in .env")
        if not verify_stripe_signature(raw_body, sig, secret):
            raise HTTPException(status_code=400, detail="Invalid Stripe webhook signature")
    elif prov == "razorpay":
        secret = os.environ.get("RAZORPAY_WEBHOOK_SECRET", "").strip()
        sig = request.headers.get("x-razorpay-signature", "")
        if not secret:
            raise HTTPException(status_code=503, detail="RAZORPAY_WEBHOOK_SECRET not configured in .env")
        if not verify_razorpay_signature(raw_body, sig, secret):
            raise HTTPException(status_code=400, detail="Invalid Razorpay webhook signature")
    else:
        raise HTTPException(status_code=400, detail="Unsupported billing webhook provider")

    with db_session() as conn:
        log_audit(conn, "webhook", "system", "billing_webhook", prov, "webhook_verified", {"bytes": len(raw_body)})
    return {"received": True, "provider": prov}


# ---------------------------------------------------------------------------
# 8. Demand Forecasting Preview (Report P2)
# ---------------------------------------------------------------------------

@router.get("/api/analytics/forecast")
def demand_forecast():
    with db_session() as conn:
        rows = conn.execute(
            """SELECT p.category, COUNT(DISTINCT r.id) AS request_hits, COALESCE(SUM(l.quantity), 0) AS current_stock
               FROM parts p
               LEFT JOIN inventory_listings l ON l.part_id = p.id
               LEFT JOIN requests r ON r.category = p.category
               GROUP BY p.category
               ORDER BY request_hits DESC"""
        ).fetchall()
    items = []
    for r in rows:
        req_hits = int(r["request_hits"] or 0)
        stock = int(r["current_stock"] or 0)
        est_monthly = max(2, req_hits * 4 + (3 if stock < 10 else 1))
        days_cover = round((stock / est_monthly) * 30, 1)
        items.append({
            "category": r["category"],
            "current_stock": stock,
            "projected_monthly_demand": est_monthly,
            "days_of_cover": days_cover,
            "reorder_recommended": days_cover < 20,
        })
    return {
        "items": items,
        "notice": "Directional reorder preview computed from simulated cluster stock & request velocity.",
    }
