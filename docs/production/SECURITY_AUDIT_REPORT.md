# Security Audit Report

**Date:** 2026-12-06  
**Scope:** Code review of auth, tenancy, webhooks, secrets, uploads — plus automated `test:phase9b` / CSRF / portal isolation.  
**Not a penetration test.** No production credentials were accessed or rotated.

---

## Findings summary

| Area | Assessment | Severity if open | Notes |
|------|------------|------------------|-------|
| Authentication (session cookies) | Present | — | `/api/auth/*`, `auth_sessions` |
| Authorization / RBAC | Present | Medium residual | Roles: dealer_admin, super_admin; finer agent RBAC limited |
| Tenant isolation | Strong in code + portal tests | Critical if regressed | `account_id` scoping; `verify:portals` / portals suite |
| SQL injection | Parameterized `sql` helpers | — | Prefer continued ban on string-concat SQL |
| XSS | React defaults; review rich text | Low–Med | Microsite/user content needs ongoing review |
| CSRF | Middleware + tests | — | `test:phase9e` CSRF coverage |
| Rate limiting | Present on auth/webhooks/leads | Low | In-app; edge WAF recommended |
| File upload | Inbox attachments base64 in DB | Medium | Size/MIME checks exist; no virus scan; storage risk |
| Webhook signatures | WA/Meta/Razorpay/MSG91/SES patterns | High if secrets unset | Unsigned allowed in some demo paths when secrets missing — **must set in staging/prod** |
| Credential encryption | AES via `PORTAL_CREDENTIALS_KEY` | High if missing | WA + portal credentials |
| Secret management | Vercel env | High | WA/Meta secrets **absent** on audited project |
| Session security | HTTP-only cookie pattern | — | Confirm Secure/SameSite in prod deploy |
| Password security | Hashed portal users | — | Bootstrap passwords from env only |
| Audit logs | Partial (billing, portal, WA evidence, conversation audit) | Medium | Not universal for every mutation |
| Data retention | Tables/policies exist | Medium | Ops runbooks needed |
| Backup/restore | Infra requirement | High until proven | See INFRASTRUCTURE_REQUIREMENTS |
| Error handling | Generally fail-closed for channels | — | `COMMUNICATIONS_ENABLED_CHANNELS=none` |
| Dependency vulns | Not scanned this session | Unknown | Run `npm audit` in CI |
| Logs leaking secrets | Sanitizers + evidence redaction | — | Continue review of `logInfo` payloads |
| Public endpoints | health, login, CTA, webhooks, OAuth callback, QR GET | — | Keep inventory reviewed |

---

## Critical / high — must fix before production certification

1. **Configure webhook signature secrets** on staging and production (`WHATSAPP_REQUIRE_SIGNATURE=1`, Meta app secret, portal webhook secret, Razorpay, MSG91, SES). Demo unsigned paths must not remain on production.  
2. **Separate staging/production secrets and databases.**  
3. **Do not enable live WhatsApp/Ads/SMS/Email** until staging evidence exists.  
4. **Attachment storage** — plan migration off DB base64 before high volume.  
5. **Billing test suite flake/cancel** observed (`test:billing` cancelled tests) — investigate before relying on it as a release gate.

---

## Tests executed (security-related)

| Suite | Result |
|-------|--------|
| `npm run test:phase9b` | pass 15 / fail 0 |
| Portal isolation (`test:portals`) | pass 94 / fail 0 |
| WhatsApp evidence sanitization | covered in `test:whatsapp` |

Unauthorized / cross-tenant: covered primarily by automated portal + session gates — **not** a full manual red-team this session.

---

## Decision

**Security posture for production go-live: NOT CERTIFIED.**  
Code foundations are present; operational secret hygiene and live webhook enforcement remain **BLOCKED** until staging configuration is completed and re-audited.
