# Phase 13 — Staging & Meta certification readiness

**Date:** 2026-12-06  
**Code baseline:** Phase 10–14 local release (see tracker)  
**Authorization:** Documentation and local tooling only. **No staging deploy. No live Meta config changes.**

## Status legend (use exactly)

| Label | Meaning |
|-------|---------|
| Development verified | Code + automated tests on local/PGlite |
| Mock verified | Provider calls mocked / demo_simulated |
| Sandbox verified | Real sandbox credentials exercised |
| Staging verified | Staging infra + real credentials tested |
| Live provider verified | Production-class provider evidence |

**This release:** Development verified + Mock verified for WhatsApp/comms suites.  
**Sandbox / Staging / Live provider:** **NOT VERIFIED** (blocked on human credentials + infra).

---

## 13.1 Staging environment inventory

### Required environment variables (names only — never print values)

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Postgres |
| `APP_ORIGIN` / `NEXT_PUBLIC_APP_URL` | Public HTTPS origin |
| `COMMUNICATIONS_PROVIDER_MODE` | `mock` \| `live` |
| `COMMUNICATIONS_ENABLED_CHANNELS` | Channel kill switches |
| `COMMUNICATIONS_WALLET_TOPUP_ENABLED` | Razorpay top-up (default off) |
| `WHATSAPP_REQUIRE_SIGNATURE` | Force webhook signature |
| `WHATSAPP_GRAPH_VERSION` | Graph API version |
| Platform Meta: App ID / Secret / ES config / verify token | Via env or Super Admin DB (`env_first` in production-like) |
| `MSG91_*` | SMS |
| AWS SES keys / region | Email |
| Exotel voice vars | Voice |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / webhook secret | Payments |
| `COMM_DISPATCH_SECRET` | Dispatch webhook auth |
| Staging allowlists | `COMM_STAGING_ALLOWLIST_*`, `COMM_STAGING_MAX_BATCH` |

### Secret manager

Prefer platform secrets (Vercel/Railway env) — never commit `.env` with live secrets.

### Database

Apply canonical migrations in order through **`035_billing_pricing_wallet_completion.sql`** (and Prisma mirrors).  
Use `npm run migrate` / `prisma migrate deploy` only with explicit env authorization.

### HTTPS / webhooks

- Public HTTPS URL for `/api/webhooks/whatsapp`
- Meta app callback + verify token
- Signature validation fail-closed when production-like

### Queues / workers

- Vercel crons in `vercel.json` for communications-dispatch / voice
- Optional Redis not required for current inline webhook processing

### Monitoring

- Structured logs (`logInfo` / `logWarn`) — no tokens
- Admin WhatsApp health: `staging-readiness.ts` / `/admin/whatsapp`
- Wallet / pricing consoles under `/admin/communications-*`

### Backup / rollback

See Phase 14 runbook. Pre-migration Postgres dump required before prod apply.

---

## 13.2 Meta verification checklist

| Item | Status |
|------|--------|
| Meta Business Verification | External — **NOT VERIFIED** |
| Meta App Review | External — **NOT VERIFIED** |
| Tech Provider (if applicable) | External — **NOT VERIFIED** |
| Permissions (whatsapp_business_management, messaging, etc.) | Document only |
| Embedded Signup config ID | Ops configure — not auto-proven |
| System user token | Preferred over temporary ES tokens |
| WABA / phone ownership | Graph-verified in ES Phase 3 code path |
| Webhook subscription | Code: `subscribeWabaWebhookApps` |
| App secret | Required for signature |
| Phone registration | Code: `registerWhatsAppCloudNumber` |
| Template approval | Sync-only; never fabricate |
| Production callback validation | Needs staging HTTPS — **NOT VERIFIED** |

---

## 13.3 Provider verification checklists

### Meta WhatsApp
Prereq: App + WABA + phone + webhook + templates.  
Safe test: demo mode / sandbox number; never blast customers.

### MSG91 SMS
Prereq: Auth key, sender, DLT template.  
Safe test: allowlisted staging numbers only.

### AWS SES
Prereq: Verified domain/identity, IAM.  
Safe test: internal recipients.

### Exotel Voice
Prereq: SID/token, DND mode.  
Safe test: `VOICE_CERTIFICATION_DRY_RUN=true`.

### Razorpay
Prereq: Key id/secret, webhook secret.  
Safe test: test mode orders; `COMMUNICATIONS_WALLET_TOPUP_ENABLED` remains off until ops enable.

---

## 13.4 Evidence report template

| Field | Value |
|-------|-------|
| Test execution time | ISO timestamp |
| Environment | local / staging / production |
| Provider | meta_whatsapp / msg91 / ses / exotel / razorpay |
| Scenario | short name |
| Correlation ID | request/job id |
| Sanitized response | status + error codes only |
| Result | PASS / FAIL / BLOCKED |
| Failure reason | if any |

**Never include:** access tokens, app secrets, card data, customer PII.

Local automated evidence class: see `npm run test:whatsapp` / `test:communications` results in tracker.

---

## 13.5 Staging gate

The application must **not** be labelled **staging-verified** until:

1. Staging Postgres with migrations 030–035 applied  
2. Real Meta (or approved sandbox) credentials configured  
3. HTTPS webhook challenge + signed POST verified  
4. Human-signed evidence rows filled  

**Current gate status: NOT VERIFIED / BLOCKED on infra + credentials.**
