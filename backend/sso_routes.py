"""Stateless OIDC Enterprise SSO routes for PartBridge / Caliber.

Uses Python standard library only (`urllib.request`, `urllib.parse`, `json`, `base64`).
Activates automatically when OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, and OIDC_ISSUER_URL
are configured in the environment. Never exposes OIDC_CLIENT_SECRET.
"""

from __future__ import annotations

import hmac
import json
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import RedirectResponse

from auth import create_access_token, decode_access_token
from database import db_session, log_audit, utc_now_iso

router = APIRouter(prefix="/api/auth/sso", tags=["sso"])


def _oidc_config() -> dict[str, str]:
    client_id = os.environ.get("GOOGLE_CLIENT_ID", "").strip() or os.environ.get("OIDC_CLIENT_ID", "").strip()
    client_secret = os.environ.get("GOOGLE_CLIENT_SECRET", "").strip() or os.environ.get("OIDC_CLIENT_SECRET", "").strip()
    issuer_url = (os.environ.get("OIDC_ISSUER_URL", "").strip() or "https://accounts.google.com").rstrip("/")
    redirect_uri = os.environ.get("OIDC_REDIRECT_URI", "").strip()
    frontend_url = os.environ.get("OIDC_FRONTEND_URL", "").strip().rstrip("/")
    if not frontend_url:
        cors_first = os.environ.get("PARTBRIDGE_CORS_ORIGINS", "http://localhost:5173").split(",")[0].strip()
        frontend_url = cors_first.rstrip("/")
    return {
        "client_id": client_id,
        "client_secret": client_secret,
        "issuer_url": issuer_url,
        "redirect_uri": redirect_uri,
        "frontend_url": frontend_url,
    }


def _is_configured(cfg: dict[str, str]) -> bool:
    return bool(
        cfg["client_id"]
        and cfg["client_secret"]
        and cfg["issuer_url"].lower() in {"https://accounts.google.com", "accounts.google.com"}
    )


def is_google_sso_required() -> bool:
    """Fail closed when Google-only auth is requested or Google credentials exist."""
    required = os.environ.get("PARTBRIDGE_REQUIRE_GOOGLE_SSO", "").strip().lower() in {"1", "true", "yes", "on"}
    credentials_present = bool(
        (os.environ.get("GOOGLE_CLIENT_ID", "").strip() or os.environ.get("OIDC_CLIENT_ID", "").strip())
        or (os.environ.get("GOOGLE_CLIENT_SECRET", "").strip() or os.environ.get("OIDC_CLIENT_SECRET", "").strip())
    )
    return required or credentials_present


def _fetch_json(url: str, data: bytes | None = None, headers: dict[str, str] | None = None) -> dict[str, Any]:
    req = urllib.request.Request(url, data=data, headers=headers or {})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _discover_oidc(issuer_url: str) -> dict[str, Any]:
    discovery_url = f"{issuer_url.rstrip('/')}/.well-known/openid-configuration"
    return _fetch_json(discovery_url)


@router.get("/status")
def sso_status():
    cfg = _oidc_config()
    configured = _is_configured(cfg)
    return {
        "configured": configured,
        "required": is_google_sso_required(),
        "provider": "google" if configured else None,
        "issuer_url": cfg["issuer_url"] if configured else None,
    }


@router.get("/login")
def sso_login(request: Request):
    cfg = _oidc_config()
    if not _is_configured(cfg):
        raise HTTPException(
            status_code=503,
            detail="Google sign-in is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the backend service.",
        )

    redirect_uri = cfg["redirect_uri"] or f"{str(request.base_url).rstrip('/')}/api/auth/sso/callback"
    try:
        meta = _discover_oidc(cfg["issuer_url"])
    except (urllib.error.URLError, json.JSONDecodeError, Exception) as exc:
        raise HTTPException(status_code=502, detail=f"OIDC discovery failed: {exc}")

    auth_endpoint = meta.get("authorization_endpoint")
    if meta.get("issuer", "").rstrip("/").lower() not in {"https://accounts.google.com", "accounts.google.com"}:
        raise HTTPException(status_code=502, detail="The configured identity provider is not Google.")
    if not auth_endpoint:
        raise HTTPException(status_code=502, detail="OIDC provider metadata missing authorization_endpoint.")

    state_token = create_access_token(
        {"purpose": "google_sso_state", "redirect_uri": redirect_uri},
        ttl_seconds=600,
    )
    params = urllib.parse.urlencode({
        "response_type": "code",
        "client_id": cfg["client_id"],
        "redirect_uri": redirect_uri,
        "scope": "openid email profile",
        "state": state_token,
    })
    response = RedirectResponse(url=f"{auth_endpoint}?{params}", status_code=302)
    response.set_cookie(
        "caliber_google_sso_state",
        state_token,
        max_age=600,
        httponly=True,
        secure=str(request.url.scheme).lower() == "https",
        samesite="lax",
        path="/api/auth/sso/callback",
    )
    return response


@router.get("/callback")
def sso_callback(
    request: Request,
    code: str = Query(default=""),
    state: str = Query(default=""),
    error: str = Query(default=""),
):
    cfg = _oidc_config()
    if not _is_configured(cfg):
        raise HTTPException(status_code=503, detail="Enterprise SSO is not configured.")
    if error:
        raise HTTPException(status_code=400, detail=f"OIDC provider returned error: {error}")
    if not code or not state:
        raise HTTPException(status_code=400, detail="Missing code or state parameter.")

    state_cookie = request.cookies.get("caliber_google_sso_state", "")
    if not state_cookie or not hmac.compare_digest(state_cookie, state):
        raise HTTPException(status_code=400, detail="Google sign-in state did not match this browser session.")

    try:
        state_payload = decode_access_token(state)
    except HTTPException:
        raise HTTPException(status_code=400, detail="Invalid or expired SSO state parameter.")
    if state_payload.get("purpose") != "google_sso_state":
        raise HTTPException(status_code=400, detail="Invalid SSO state purpose.")

    redirect_uri = state_payload.get("redirect_uri") or cfg["redirect_uri"]
    try:
        meta = _discover_oidc(cfg["issuer_url"])
        token_endpoint = meta.get("token_endpoint")
        if not token_endpoint:
            raise HTTPException(status_code=502, detail="OIDC provider metadata missing token_endpoint.")

        form_data = urllib.parse.urlencode({
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": redirect_uri,
            "client_id": cfg["client_id"],
            "client_secret": cfg["client_secret"],
        }).encode("utf-8")
        tokens = _fetch_json(
            token_endpoint,
            data=form_data,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )

        profile: dict[str, Any] = {}
        userinfo_endpoint = meta.get("userinfo_endpoint")
        access_tok = tokens.get("access_token")
        if userinfo_endpoint and access_tok:
            profile = _fetch_json(
                userinfo_endpoint,
                headers={"Authorization": f"Bearer {access_tok}"},
            )
    except HTTPException:
        raise
    except (urllib.error.URLError, json.JSONDecodeError, Exception) as exc:
        raise HTTPException(status_code=502, detail=f"OIDC token exchange failed: {exc}")

    email = str(profile.get("email") or "").strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="OIDC profile did not include an email address.")
    email_verified = profile.get("email_verified", profile.get("verified_email", False))
    if email_verified is not True and str(email_verified).lower() != "true":
        raise HTTPException(status_code=403, detail="A Google-verified email address is required.")
    full_name = str(profile.get("name") or email.split("@")[0]).strip()

    with db_session() as conn:
        user_row = conn.execute("SELECT * FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if user_row:
            user = dict(user_row)
        else:
            uid = f"usr-sso-{uuid.uuid4().hex[:8]}"
            now = utc_now_iso()
            initials = "".join(part[0] for part in full_name.split()[:2]).upper() or "SS"
            # Provision safely as least-privilege 'buyer' (never auto-admin)
            conn.execute(
                """INSERT INTO users (id, name, email, role, title, organisation_id, avatar_initials, created_at)
                   VALUES (?, ?, ?, 'buyer', 'SSO User', 'org-buyer-1', ?, ?)""",
                (uid, full_name, email, initials, now),
            )
            user_row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
            user = dict(user_row)

        log_audit(conn, user["id"], user["role"], "auth", user["id"], "sso_login", {"provider": "oidc", "email": email})

    jwt_token = create_access_token({
        "sub": user["id"],
        "email": user["email"],
        "name": user["name"],
        "role": user["role"],
        "org_id": user.get("organisation_id") or "org-buyer-1",
    })

    fragment = urllib.parse.urlencode({
        "sso_token": jwt_token,
        "sso_email": user["email"],
        "sso_name": user["name"],
        "sso_role": user["role"],
        "sso_org_id": user.get("organisation_id") or "org-buyer-1",
    })
    response = RedirectResponse(url=f"{cfg['frontend_url']}/#{fragment}", status_code=302)
    response.delete_cookie("caliber_google_sso_state", path="/api/auth/sso/callback")
    return response
