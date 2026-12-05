# Staging infrastructure owner handoff

**Status as of 2026-12-05 (agent session):** staging host, secret store, `DATABASE_URL`, provider credentials, Razorpay test keys, Vercel/AWS/Doppler CLIs, and allowlisted recipient identities are **not available** in the agent environment. Live channel proofs, Razorpay Checkout, and internal pilot **cannot** be executed until the items below are provided.

This document is the exact unblock checklist for DevOps / messaging / finance owners. Do **not** commit secrets. Do **not** deploy production from this guide. Do **not** send promotional blasts.

Related: [`.env.staging.example`](../../.env.staging.example), [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md), [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md), [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md).

---

## 0. Access the agent / operator needs

Provide **one** of:

1. Staging Preview/host URL + ability to set env vars in the secret store, **or**
2. A gitignored `.env.staging` on an authorized workstation (never commit), **or**
3. Doppler/Vercel/AWS SSO credentials for the staging project

Plus authorized internal allowlist identities (email + MSISDN last-4 only in git).

---

## 1. Staging host + HTTPS

### Option A — Vercel Preview / Staging project

```bash
# Install CLI once
npm i -g vercel

# Link project (staging, not production)
vercel link

# Confirm HTTPS URL
vercel ls
# Record: https://<staging-host>
```

Set env vars for the **Preview** / staging project only (Project Settings → Environment Variables, or):

```bash
# Example pattern — values from secret store, never echoed to chat/git
vercel env add COMMUNICATIONS_PROVIDER_MODE preview
# …repeat for each key in .env.staging.example
```

### Option B — Custom VM / container

```bash
# Require TLS termination (Caddy/nginx/ALB) before public webhooks
# Health:
curl -fsS https://<STAGING_HOST>/api/health || curl -fsS https://<STAGING_HOST>/
```

Confirm:

- [ ] HTTPS certificate valid  
- [ ] App boots without instrumentation throw  
- [ ] Webhook paths reachable only over HTTPS  

---

## 2. Secret store configuration (required keys)

Copy [`.env.staging.example`](../../.env.staging.example) into the secret manager. **Safety defaults for first boot:**

```bash
NODE_ENV=production
# VERCEL_ENV=preview   # keep Preview ≠ production alias if using Vercel

DATABASE_URL=postgresql://…/sambhal_staging

COMMUNICATIONS_PROVIDER_MODE=live
# Enable ONLY channels with verified credentials + active pricing.
# empty or "none" = all channels OFF on live hosts (fail-closed):
COMMUNICATIONS_ENABLED_CHANNELS=none

COMM_DISPATCH_SECRET=<openssl rand -hex 32>
COMM_STAGING_MAX_BATCH=1
COMM_STAGING_ALLOWLIST_EMAILS=<authorized-internal@company>
COMM_STAGING_ALLOWLIST_PHONES=<authorized-E.164-digits>

WHATSAPP_REQUIRE_SIGNATURE=1
SES_ALLOW_SNS_WITHOUT_SHARED_SECRET=0

RAZORPAY_KEY_ID=rzp_test_…
RAZORPAY_KEY_SECRET=…
RAZORPAY_WEBHOOK_SECRET=<openssl rand -hex 32>
RAZORPAY_MODE=test

PORTAL_CREDENTIALS_KEY=<openssl rand -hex 32>
PORTAL_WEBHOOK_SECRET=<openssl rand -hex 32>
```

Generate secrets:

```bash
openssl rand -hex 32
```

Per-channel secrets (add only when ready; leave channel out of `COMMUNICATIONS_ENABLED_CHANNELS` until Live Provider Verified):

| Channel | Required env |
|---|---|
| SES | `SES_FROM_EMAIL`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `SES_WEBHOOK_SECRET` |
| MSG91 | `MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, `MSG91_TEMPLATE_ID`, `MSG91_WEBHOOK_SECRET` |
| WhatsApp | `WHATSAPP_APP_SECRET`, Meta/WABA dealer connection, template |
| Razorpay | test keys only until Staging Verified |

**Mock forbidden on production-like hosts:** `assertCommunicationsProductionReady()` rejects `COMMUNICATIONS_PROVIDER_MODE=mock` when `NODE_ENV=production`, `VERCEL_ENV=production`, or mode=`live`.

---

## 3. Database connectivity + migration 022

```bash
# From repo root with staging DATABASE_URL loaded (secret store / sourced .env.staging)
export DATABASE_URL='postgresql://…/sambhal_staging'

# Connectivity
psql "$DATABASE_URL" -c 'select now(), current_database();'

# Backup BEFORE migrate (required)
pg_dump "$DATABASE_URL" --format=custom --file="sambhal_staging_pre_022_$(date -u +%Y%m%dT%H%M%SZ).dump"
# Record backup path / snapshot id in STAGING_EXECUTION_REPORT.md

# Apply migrations (includes 022_communications_production_hardening.sql)
npm run migrate

# Verify 022 objects
psql "$DATABASE_URL" -c "select column_name from information_schema.columns where table_name='campaign_messages' and column_name in ('delivery_state','billing_state');"
psql "$DATABASE_URL" -c "select to_regclass('public.communication_wallet_payments'), to_regclass('public.whatsapp_oauth_states');"
psql "$DATABASE_URL" -c "select name from schema_migrations where name like '022%' ;"
```

Recovery: [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md).

---

## 4. Application startup validation

```bash
# On a machine with staging env loaded (or after deploy)
npm run verify:communications-staging
# Expect: PASS helpers; for live mode with enabled channels, env_ok:true and no blockers
# Intentionally disabled channels should be omitted from COMMUNICATIONS_ENABLED_CHANNELS
```

Boot the staging deploy and confirm logs show no `[communications] production config blocked startup`.

---

## 5. Dispatch cron

Schedule every 1 minute (or 30s) against staging HTTPS:

```bash
curl -fsS -X POST "https://<STAGING_HOST>/api/webhooks/communications-dispatch" \
  -H "content-type: application/json" \
  -H "x-sambhal-webhook-secret: $COMM_DISPATCH_SECRET"
```

Negative check (must 401):

```bash
curl -sS -o /dev/null -w "%{http_code}\n" -X POST \
  "https://<STAGING_HOST>/api/webhooks/communications-dispatch" \
  -H "x-sambhal-webhook-secret: wrong"
# expect 401
```

Vercel Cron example (project `vercel.json` / dashboard) — header must carry the secret your platform supports; if headers are limited, use an external scheduler (GitHub Actions, Cloud Scheduler) with the header above.

---

## 6. Webhook routes (register in vendor consoles)

| Provider | Staging URL | Auth |
|---|---|---|
| MSG91 DLR | `https://<STAGING_HOST>/api/webhooks/msg91` | `x-sambhal-webhook-secret` / Bearer = `MSG91_WEBHOOK_SECRET` |
| SES / SNS | `https://<STAGING_HOST>/api/webhooks/ses` | `x-sambhal-webhook-secret` = `SES_WEBHOOK_SECRET` (+ SNS signature fields) |
| Meta WhatsApp | `https://<STAGING_HOST>/api/webhooks/whatsapp` | `X-Hub-Signature-256` with `WHATSAPP_APP_SECRET` |
| Razorpay | existing billing webhook path used by wallet top-up | `RAZORPAY_WEBHOOK_SECRET` |

Unauthorized probe examples:

```bash
curl -sS -o /dev/null -w "%{http_code}\n" -X POST \
  "https://<STAGING_HOST>/api/webhooks/msg91" -H 'content-type: application/json' -d '{}'
# expect 401
```

---

## 7. Active pricing before any live channel enable

```bash
# Via admin UI /api/admin/communications/pricing:
# 1) Insert verified vendor costs as draft/verified
# 2) Dual-review
# 3) Promote status=active ONLY for channels about to be proofed
# Live getActivePrice ignores draft seeds when COMMUNICATIONS_PROVIDER_MODE=live
```

See [`PRICING_VERIFICATION_SHEET.md`](./PRICING_VERIFICATION_SHEET.md).

---

## 8. Channel enable sequence (after each Live Provider Verified)

```bash
# Example: only SES verified → enable email only
COMMUNICATIONS_ENABLED_CHANNELS=email
COMM_STAGING_MAX_BATCH=1
# Redeploy / refresh env, then run LIVE_PROVIDER_PROOF_PROCEDURES + internal pilot
```

Internal pilot = **one** internal dealer account; batch stays 1; no general dealer entitlements.

---

## 9. What to return to the agent / release owner

Paste **non-secret** evidence only:

1. Staging HTTPS URL  
2. Migration 022 applied + backup id  
3. `verify:communications-staging` JSON with secrets redacted (`present`/`MISSING` only)  
4. Per channel: message id **prefix**, wallet before/after, webhook status  
5. Razorpay test order id + single credit confirmation  
6. Internal pilot dealer slug (not credentials)

Then update [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md) gates.

---

## Explicit STOP conditions (current)

| Dependency | Status |
|---|---|
| Staging host URL | **MISSING** |
| Secret store / `.env.staging` | **MISSING** |
| `DATABASE_URL` staging | **MISSING** |
| AWS SES credentials + verified identity | **MISSING** |
| MSG91 + DLT template | **MISSING** |
| Meta app / WABA / template | **MISSING** |
| Razorpay `rzp_test_` keys | **MISSING** |
| Authorized allowlist recipients | **MISSING** |
| Active pricing rows | **MISSING** |

Until these are supplied, Tasks 2–5 of Final Staging Execution remain **BLOCKED**.
