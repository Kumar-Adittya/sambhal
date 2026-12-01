# Production Readiness — Portal Integrations (Phase 5)

**Status:** Phase 5 complete (framework + honest capability reporting)  
**Branch:** `cursor/portal-integrations-2308`

## Executive answers (required)

### 1. Which portal adapters are production-ready?

| Portal | Production-ready? |
|---|---|
| 99acres | **No** — placeholder adapter |
| Housing.com | **No** — placeholder adapter |
| Magicbricks | **No** — placeholder adapter |
| Justdial | **No** — placeholder adapter (CSV/manual) |
| NoBroker | **No** — placeholder adapter |

**None** are production-ready. Mock/demo tests do not qualify.

### 2. Which capabilities are verified?

**Verified in Sambhal (implementation exists):**

- Lead webhook **receivers** for 99acres, Housing, Magicbricks, NoBroker (partner push still pending approval).
- Lead email/API **ingest fallback** (`/api/portal/leads/ingest`).
- Authorized **XML/CSV feed generation** + validation + history (export ≠ published).
- Credential encryption, rotation, audit, connection-test workflow.
- Onboarding wizard, dead-letter sweep, token-expiry alerts, PII masking helpers.
- Demo Mode property distribution & CRM lead sync (Phases 1–4).

**Not verified against live partner APIs:**

- property_publish / update / delist for any portal.
- Official partner authentication, pagination, token refresh against real endpoints.
- Partner-specific webhook signature schemes beyond Sambhal shared secret / HMAC.

### 3. Which credentials are still required?

Per portal (when pursuing live access):

- **99acres:** feed_username, feed_password, account_id, webhook_secret  
- **Housing.com:** client_id, client_secret, api_key, webhook_secret  
- **Magicbricks:** api_key, client_id, client_secret, account_id, webhook_secret  
- **Justdial:** partner CSV account label; optional api_key if offered  
- **NoBroker:** api_key, account_id, webhook_secret  

Plus environment: `PORTAL_CREDENTIALS_KEY`, `PORTAL_WEBHOOK_SECRET`, production `DATABASE_URL`.

### 4. Which partner approvals are pending?

All portals: **pending** for live publish / official lead API where status is Unknown.  
Webhook *delivery from partner* also pending until each partner authorizes push to Sambhal URLs.

### 5. Remaining security or deployment blockers

- Set dedicated `PORTAL_CREDENTIALS_KEY` (do not rely on demo fallback key).
- Set `PORTAL_WEBHOOK_SECRET` so unsigned webhooks are rejected.
- Run on Postgres (`DATABASE_URL`), not PGlite, for production.
- Obtain official partner API documentation before implementing production adapters.
- Do not enable `can_publish=true` / `connection_status=connected` until authenticated live tests pass.
- Review WhatsApp / n8n secrets separately if those channels are used.

## Delivered in Phase 5

- Capability registry with Supported / Unsupported / Unknown + approval + credentials + docs URL
- Secure credential management (encrypt, rotate, test, clear, audit; no frontend secret leakage)
- Portal onboarding wizard (`/portal/integrations/onboarding`)
- XML/CSV feed generate / validate / preview / history
- Operational health: failed jobs, dead-letter, token alerts, env validation
- PII masking helpers; retention table; lifecycle labels
- Tests: `production.integration.test.ts`
- Docs: this file + `PORTAL_INTEGRATION_GUIDE.md` + `PORTAL_CAPABILITY_MATRIX.md`

## What was deliberately not done

- Reverse-engineering or scraping portal websites
- Claiming Connected / production-ready from Demo Mode
- Real publish calls to partner networks without authorization
