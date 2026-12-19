"""Env-driven external provider adapters (stdlib only).

Each adapter executes a real HTTP/SMTP request when its `.env` credentials are
present, and returns a clean `simulated` / `awaiting_env` response otherwise so
local development and tests never break.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import smtplib
import ssl
import urllib.parse
import urllib.request
from email.message import EmailMessage
from typing import Any


def _http_post_json(url: str, body: dict[str, Any], headers: dict[str, str], timeout: int = 8) -> dict[str, Any]:
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", **headers},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else {"status_code": resp.status}


def send_webhook_alert(payload: dict[str, Any]) -> dict[str, Any]:
    url = os.environ.get("ALERT_WEBHOOK_URL", "").strip()
    if not url:
        return {"delivered": False, "mode": "simulated", "reason": "ALERT_WEBHOOK_URL not configured"}
    try:
        resp = _http_post_json(url, payload, headers={})
        return {"delivered": True, "mode": "live_webhook", "response": resp}
    except Exception as exc:
        return {"delivered": False, "mode": "error", "reason": str(exc)[:200]}


def send_email_alert(to_email: str, subject: str, body_text: str) -> dict[str, Any]:
    resend_key = os.environ.get("RESEND_API_KEY", "").strip()
    email_from = os.environ.get("SMTP_FROM", "").strip() or os.environ.get("RESEND_FROM", "").strip()
    if resend_key and email_from:
        try:
            resp = _http_post_json(
                "https://api.resend.com/emails",
                {"from": email_from, "to": [to_email], "subject": subject, "text": body_text},
                headers={"Authorization": f"Bearer {resend_key}"},
            )
            return {"delivered": True, "mode": "live_resend", "response": resp}
        except Exception as exc:
            return {"delivered": False, "mode": "error", "reason": str(exc)[:200]}

    smtp_host = os.environ.get("SMTP_HOST", "").strip()
    if smtp_host and email_from:
        smtp_port = int(os.environ.get("SMTP_PORT", "587"))
        smtp_user = os.environ.get("SMTP_USER", "").strip()
        smtp_pass = os.environ.get("SMTP_PASS", "").strip()
        try:
            msg = EmailMessage()
            msg["From"] = email_from
            msg["To"] = to_email
            msg["Subject"] = subject
            msg.set_content(body_text)
            ctx = ssl.create_default_context()
            with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
                server.starttls(context=ctx)
                if smtp_user and smtp_pass:
                    server.login(smtp_user, smtp_pass)
                server.send_message(msg)
            return {"delivered": True, "mode": "live_smtp"}
        except Exception as exc:
            return {"delivered": False, "mode": "error", "reason": str(exc)[:200]}

    return {"delivered": False, "mode": "simulated", "reason": "RESEND_API_KEY or SMTP_HOST/SMTP_FROM not configured"}


def send_whatsapp_alert(to_phone_e164: str, message: str) -> dict[str, Any]:
    token = os.environ.get("WHATSAPP_TOKEN", "").strip()
    phone_id = os.environ.get("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    if not token or not phone_id:
        return {"delivered": False, "mode": "simulated", "reason": "WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID not configured"}
    try:
        url = f"https://graph.facebook.com/v20.0/{phone_id}/messages"
        body = {
            "messaging_product": "whatsapp",
            "to": to_phone_e164.replace("+", "").replace(" ", ""),
            "type": "text",
            "text": {"body": message[:1000]},
        }
        resp = _http_post_json(url, body, headers={"Authorization": f"Bearer {token}"})
        return {"delivered": True, "mode": "live_whatsapp", "response": resp}
    except Exception as exc:
        return {"delivered": False, "mode": "error", "reason": str(exc)[:200]}


def dispatch_alert(channel: str, target: str, subject: str, message: str) -> dict[str, Any]:
    ch = (channel or "").lower()
    if "whatsapp" in ch:
        return send_whatsapp_alert(target, message)
    if "email" in ch:
        return send_email_alert(target, subject, message)
    return send_webhook_alert({"target": target, "subject": subject, "message": message})


def create_billing_checkout(
    org_id: str,
    plan_tier: str,
    amount_inr: int,
    success_url: str,
    cancel_url: str,
) -> dict[str, Any]:
    """Create a live Stripe Checkout Session or Razorpay Order when credentials exist."""
    stripe_key = os.environ.get("STRIPE_SECRET_KEY", "").strip()
    if stripe_key:
        try:
            form_data = urllib.parse.urlencode({
                "mode": "subscription",
                "success_url": success_url,
                "cancel_url": cancel_url,
                "line_items[0][quantity]": "1",
                "line_items[0][price_data][currency]": "inr",
                "line_items[0][price_data][unit_amount]": str(amount_inr * 100),
                "line_items[0][price_data][recurring][interval]": "month",
                "line_items[0][price_data][product_data][name]": f"PartBridge {plan_tier.title()} Plan",
                "metadata[org_id]": org_id,
                "metadata[plan_tier]": plan_tier,
            }).encode("utf-8")
            req = urllib.request.Request(
                "https://api.stripe.com/v1/checkout/sessions",
                data=form_data,
                headers={
                    "Authorization": f"Bearer {stripe_key}",
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return {
                    "mode": "live_stripe",
                    "checkout_url": data.get("url"),
                    "session_id": data.get("id"),
                }
        except Exception as exc:
            return {"mode": "error", "provider": "stripe", "reason": str(exc)[:200]}

    rzp_id = os.environ.get("RAZORPAY_KEY_ID", "").strip()
    rzp_secret = os.environ.get("RAZORPAY_KEY_SECRET", "").strip()
    if rzp_id and rzp_secret:
        try:
            basic = base64.b64encode(f"{rzp_id}:{rzp_secret}".encode("utf-8")).decode("ascii")
            resp = _http_post_json(
                "https://api.razorpay.com/v1/orders",
                {
                    "amount": amount_inr * 100,
                    "currency": "INR",
                    "receipt": f"pb_{org_id}_{plan_tier}",
                    "notes": {"org_id": org_id, "plan_tier": plan_tier},
                },
                headers={"Authorization": f"Basic {basic}"},
            )
            return {"mode": "live_razorpay", "order_id": resp.get("id"), "key_id": rzp_id}
        except Exception as exc:
            return {"mode": "error", "provider": "razorpay", "reason": str(exc)[:200]}

    return {
        "mode": "awaiting_env",
        "reason": "Set STRIPE_SECRET_KEY or RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET in .env to enable live checkout.",
    }


def verify_razorpay_signature(raw_body: bytes, signature: str, secret: str) -> bool:
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_stripe_signature(raw_body: bytes, header_value: str, secret: str) -> bool:
    if not secret or not header_value:
        return False
    parts = dict(item.split("=", 1) for item in header_value.split(",") if "=" in item)
    ts = parts.get("t", "")
    v1 = parts.get("v1", "")
    if not ts or not v1:
        return False
    signed = f"{ts}.".encode("utf-8") + raw_body
    expected = hmac.new(secret.encode("utf-8"), signed, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, v1)
