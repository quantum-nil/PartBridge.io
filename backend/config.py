"""Centralized environment configuration for PartBridge.io.

Loads a local `.env` file (project root or backend/) using Python stdlib only,
so pasting real keys into `.env` activates live providers immediately with zero
code changes. Never prints or exposes secret values.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any


def load_dotenv(search_paths: list[Path] | None = None) -> list[str]:
    """Load key=value pairs from `.env` without overriding existing OS env vars."""
    if search_paths is None:
        backend_dir = Path(__file__).resolve().parent
        search_paths = [backend_dir.parent / ".env", backend_dir / ".env"]

    loaded: list[str] = []
    for env_path in search_paths:
        if not env_path.is_file():
            continue
        for raw in env_path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
                loaded.append(key)
    return loaded


def _bool_env(name: str, default: bool = False) -> bool:
    val = os.environ.get(name, "").strip().lower()
    if not val:
        return default
    return val in ("1", "true", "yes", "on")


# Automatically load `.env` on import
load_dotenv()


def get_settings() -> dict[str, Any]:
    return {
        "database_url": os.environ.get("DATABASE_URL", "").strip(),
        "redis_url": os.environ.get("REDIS_URL", "").strip(),
        "enforce_auth": _bool_env("PARTBRIDGE_ENFORCE_AUTH", False),
        "jwt_secret_configured": bool(os.environ.get("PARTBRIDGE_JWT_SECRET", "").strip()),
        "gemini_configured": bool(os.environ.get("GEMINI_API_KEY", "").strip()),
        "openai_configured": bool(os.environ.get("OPENAI_API_KEY", "").strip()),
        "resend_configured": bool(os.environ.get("RESEND_API_KEY", "").strip()),
        "smtp_configured": bool(os.environ.get("SMTP_HOST", "").strip() and os.environ.get("SMTP_FROM", "").strip()),
        "webhook_configured": bool(os.environ.get("ALERT_WEBHOOK_URL", "").strip()),
        "whatsapp_configured": bool(
            os.environ.get("WHATSAPP_TOKEN", "").strip()
            and os.environ.get("WHATSAPP_PHONE_NUMBER_ID", "").strip()
        ),
        "stripe_configured": bool(os.environ.get("STRIPE_SECRET_KEY", "").strip()),
        "razorpay_configured": bool(
            os.environ.get("RAZORPAY_KEY_ID", "").strip()
            and os.environ.get("RAZORPAY_KEY_SECRET", "").strip()
        ),
    }


def get_integration_readiness() -> dict[str, Any]:
    """Safe, secret-free readiness matrix for the Admin dashboard and health checks."""
    s = get_settings()
    return {
        "llm_extraction": {
            "status": "live" if (s["gemini_configured"] or s["openai_configured"]) else "awaiting_env",
            "provider": "gemini" if s["gemini_configured"] else ("openai" if s["openai_configured"] else "deterministic_fallback"),
            "env_keys": ["GEMINI_API_KEY", "OPENAI_API_KEY"],
        },
        "database": {
            "status": "configured" if s["database_url"] else "sqlite_local",
            "provider": "postgresql" if s["database_url"].startswith("postgres") else "sqlite",
            "env_keys": ["DATABASE_URL"],
        },
        "rate_limiting": {
            "status": "configured" if s["redis_url"] else "in_memory_local",
            "provider": "redis" if s["redis_url"] else "memory",
            "env_keys": ["REDIS_URL"],
        },
        "email_alerts": {
            "status": "live" if (s["resend_configured"] or s["smtp_configured"]) else "awaiting_env",
            "provider": "resend" if s["resend_configured"] else ("smtp" if s["smtp_configured"] else "simulated_log"),
            "env_keys": ["RESEND_API_KEY", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"],
        },
        "webhook_alerts": {
            "status": "live" if s["webhook_configured"] else "awaiting_env",
            "provider": "http_webhook" if s["webhook_configured"] else "simulated_log",
            "env_keys": ["ALERT_WEBHOOK_URL"],
        },
        "whatsapp_alerts": {
            "status": "live" if s["whatsapp_configured"] else "awaiting_env",
            "provider": "meta_whatsapp_cloud" if s["whatsapp_configured"] else "simulated_log",
            "env_keys": ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
        },
        "payments": {
            "status": "live" if (s["stripe_configured"] or s["razorpay_configured"]) else "awaiting_env",
            "provider": "stripe" if s["stripe_configured"] else ("razorpay" if s["razorpay_configured"] else "simulated_ledger"),
            "env_keys": [
                "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET",
                "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET",
            ],
        },
        "security": {
            "jwt_secret_custom": s["jwt_secret_configured"],
            "enforce_auth": s["enforce_auth"],
            "env_keys": ["PARTBRIDGE_JWT_SECRET", "PARTBRIDGE_ENFORCE_AUTH", "PARTBRIDGE_CORS_ORIGINS"],
        },
    }
