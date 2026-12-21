"""Isolated unit/integration tests for stateless OIDC Enterprise SSO routes."""

from __future__ import annotations

import os
import sys
import tempfile
import urllib.parse
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient

import database
from main import app
from seed import seed_database


def _make_client():
    fd, path = tempfile.mkstemp(prefix="pb_sso_", suffix=".db")
    os.close(fd)
    old_path = database.DB_PATH
    database.DB_PATH = Path(path)
    database.init_db()
    seed_database(force=True)
    client = TestClient(app, follow_redirects=False)

    def cleanup():
        database.DB_PATH = old_path
        try:
            os.remove(path)
        except OSError:
            pass

    return client, cleanup


def test_sso_status_and_login_unconfigured():
    client, cleanup = _make_client()
    try:
        with patch.dict(os.environ, {
            "GOOGLE_CLIENT_ID": "", "GOOGLE_CLIENT_SECRET": "",
            "OIDC_CLIENT_ID": "", "OIDC_CLIENT_SECRET": "", "OIDC_ISSUER_URL": "",
            "PARTBRIDGE_REQUIRE_GOOGLE_SSO": "false",
        }):
            st = client.get("/api/auth/sso/status")
            assert st.status_code == 200
            assert st.json()["configured"] is False
            assert st.json()["provider"] is None

            login = client.get("/api/auth/sso/login")
            assert login.status_code == 503
    finally:
        cleanup()


def test_google_only_mode_blocks_password_login_and_registration():
    client, cleanup = _make_client()
    try:
        with patch.dict(os.environ, {
            "PARTBRIDGE_REQUIRE_GOOGLE_SSO": "true",
            "GOOGLE_CLIENT_ID": "",
            "GOOGLE_CLIENT_SECRET": "",
            "OIDC_CLIENT_ID": "",
            "OIDC_CLIENT_SECRET": "",
            "OIDC_ISSUER_URL": "https://accounts.google.com",
        }):
            login = client.post("/api/auth/login", json={"email": "buyer@example.com", "password": "secret"})
            register = client.post("/api/auth/register", json={
                "name": "Buyer", "email": "buyer@example.com", "password": "secret123",
            })
            status = client.get("/api/auth/sso/status")
            assert login.status_code == 403
            assert register.status_code == 403
            assert status.json()["required"] is True
            assert status.json()["configured"] is False
    finally:
        cleanup()


def test_sso_login_and_callback_provisions_least_privilege_user():
    client, cleanup = _make_client()
    try:
        env = {
            "GOOGLE_CLIENT_ID": "",
            "GOOGLE_CLIENT_SECRET": "",
            "OIDC_CLIENT_ID": "test-client-id",
            "OIDC_CLIENT_SECRET": "test-secret",
            "OIDC_ISSUER_URL": "https://accounts.google.com",
            "OIDC_FRONTEND_URL": "https://caliber-com.onrender.com",
        }
        fake_meta = {
            "issuer": "https://accounts.google.com",
            "authorization_endpoint": "https://accounts.google.com/authorize",
            "token_endpoint": "https://oauth2.googleapis.com/token",
            "userinfo_endpoint": "https://openidconnect.googleapis.com/v1/userinfo",
        }

        def fake_fetch(url, data=None, headers=None):
            if url.endswith("/.well-known/openid-configuration"):
                return fake_meta
            if url == fake_meta["token_endpoint"]:
                return {"access_token": "mock-access-token"}
            if url == fake_meta["userinfo_endpoint"]:
                return {"email": "sso.engineer@factory.example", "email_verified": True, "name": "SSO Engineer"}
            raise AssertionError(f"Unexpected URL: {url}")

        with patch.dict(os.environ, env), patch("sso_routes._fetch_json", side_effect=fake_fetch):
            st = client.get("/api/auth/sso/status")
            assert st.status_code == 200
            assert st.json()["configured"] is True
            assert "test-secret" not in st.text

            login = client.get("/api/auth/sso/login")
            assert login.status_code == 302
            assert "caliber_google_sso_state=" in login.headers["set-cookie"]
            loc = login.headers["location"]
            assert loc.startswith("https://accounts.google.com/authorize?")
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(loc).query)
            state = qs["state"][0]

            # Bad state rejected
            bad = client.get("/api/auth/sso/callback?code=abc&state=tampered")
            assert bad.status_code == 400

            # Valid callback provisions user as least-privilege buyer and returns JWT
            cb = client.get(f"/api/auth/sso/callback?code=goodcode&state={urllib.parse.quote(state)}")
            assert cb.status_code == 302, cb.text
            cb_loc = cb.headers["location"]
            assert cb_loc.startswith("https://caliber-com.onrender.com/#")
            cb_qs = urllib.parse.parse_qs(urllib.parse.urlparse(cb_loc).fragment)
            assert cb_qs["sso_email"][0] == "sso.engineer@factory.example"
            assert cb_qs["sso_role"][0] == "buyer"
            assert cb_qs["sso_token"][0]
    finally:
        cleanup()


def test_google_sso_and_password_auth_coexist_when_not_required():
    client, cleanup = _make_client()
    try:
        with patch.dict(os.environ, {
            "PARTBRIDGE_REQUIRE_GOOGLE_SSO": "false",
            "OIDC_CLIENT_ID": "test-client-id",
            "OIDC_CLIENT_SECRET": "test-secret",
            "OIDC_ISSUER_URL": "https://accounts.google.com",
        }):
            status = client.get("/api/auth/sso/status")
            assert status.status_code == 200
            assert status.json()["configured"] is True
            assert status.json()["required"] is False

            reg = client.post("/api/auth/register", json={
                "name": "Local User",
                "email": "local.user@factory.example",
                "password": "password123",
            })
            assert reg.status_code == 200, reg.text
            assert reg.json()["access_token"]
            assert reg.json()["user"]["email"] == "local.user@factory.example"

            login = client.post("/api/auth/login", json={
                "email": "local.user@factory.example",
                "password": "password123",
            })
            assert login.status_code == 200, login.text
            assert login.json()["access_token"]
            assert login.json()["user"]["role"] == "buyer"
    finally:
        cleanup()
