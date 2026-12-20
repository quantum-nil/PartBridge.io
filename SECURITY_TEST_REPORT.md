# PartBridge.io — Security Test Report (`SECURITY_TEST_REPORT.md`)

> Executed via `backend/tests/test_security_hardening.py` and `backend/tests/test_multimodal_ai.py`.

| Attack Vector | Expected Result | Actual Result |
|---|---|---|
| Tenant A reads Tenant B RFQ | HTTP `403` | **PASS (`403`)** |
| Supplier 1 reads Supplier 2 quotation | HTTP `403` | **PASS (`403`)** |
| Engineer attempts PO approval | HTTP `403` | **PASS (`403`)** |
| Supplier user attempts `manage_users` escalation | HTTP `403` | **PASS (`403`)** |
| Auditor / Engineer attempts inventory adjustment | HTTP `403` | **PASS (`403`)** |
| Supplier user attempts unauthorized sensitive export | HTTP `403` | **PASS (`403`)** |
| Reused refresh token after rotation | HTTP `401` + terminate all user sessions | **PASS (`401`)** |
| Access after logout-all | HTTP `401` | **PASS (`401`)** |
| Brute-force login burst (>5 in window) | HTTP `429` | **PASS (`429`)** |
| Path traversal / `.exe` / spoofed PNG / oversize upload | Rejected (`ValueError`) | **PASS** |
| SSRF to loopback / RFC1918 / metadata / `file://` | Rejected (`ValueError`) | **PASS** |
| SQLi / shell / SSRF via AI assistant prompt | Blocked (`status: blocked`) | **PASS** |
| AI assistant mutating PO/stock action | Proposal only (`requires_human_approval: true`) | **PASS** |

## Honest Open Security Items
- Live PostgreSQL `FORCE ROW LEVEL SECURITY` execution test awaits a live Postgres CI service container.
- OWASP ZAP DAST & automated `pip-audit` / `npm audit` CI jobs remain planned.
