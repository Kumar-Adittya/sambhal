# Infrastructure Requirements

**Date:** 2026-12-06  
**Observed today:** Next.js on Vercel project `sambhal`; Postgres via Prisma/Neon-style URLs in env; **no** Redis, **no** `vercel.json` crons, attachments in Postgres, background work via HTTP webhook + DB `SKIP LOCKED` queues.

Do not invent services that are not configured.

---

## Required services (minimum reliable)

| Service | Purpose | Current state | Recommendation |
|---------|---------|---------------|----------------|
| Next.js host (Vercel or equiv.) | App + API routes | Vercel project present | Keep; enable Preview as staging |
| Managed Postgres | Primary data store | Connection strings on Vercel | Staging DB **separate** from production |
| Secrets manager | Env vars | Vercel env (incomplete WA/Meta) | Staging vs production separation |
| Cron | Campaign dispatch, reclaim | **vercel.json** cron `*/5 * * * *` → `/api/webhooks/communications-dispatch` | Set `COMM_DISPATCH_SECRET` or `CRON_SECRET`; Vercel Cron Pro may be required |
| Object storage | Media, attachments | **Implemented** (`local` default, `s3` when `S3_BUCKET` set) | Set `OBJECT_STORAGE_DRIVER=s3` + bucket in staging/prod |
| Error monitoring | Runtime errors | Not evidenced in repo | Sentry or Vercel Observability |
| Log drain | Audit/ops | Platform logs only | Vercel log drain optional |
| Email (SES) | Campaigns + transactional | Code present; secrets absent | Configure for staging then prod |
| SMS (MSG91) | Campaigns | Code present; secrets absent | Configure with DLT |
| Meta apps | WA + Ads | Code present; secrets absent | Dedicated staging Meta app |
| Razorpay | Billing | Code present; demo without keys | Test mode then live |
| CDN | Microsite assets | Vercel CDN for app | Blob CDN for uploads |

**Not required for MVP if deferred:** Redis (queues are Postgres), Elasticsearch, Kubernetes.

---

## Hosting options

1. **Current path:** Vercel (frontend + serverless/Fluid functions) + managed Postgres.  
2. **Workers:** Prefer scheduled HTTP (Vercel Cron or external) hitting signed webhooks; alternatively a small always-on worker later.  
3. **Avoid:** Running Meta webhooks only on localhost; need public HTTPS staging URL.

---

## Environment variables (checklist)

See `.env.example` and `.env.staging.example`. Critical groups:

- Database: `DATABASE_URL` (+ pooled/unpooled variants as used)
- Bootstrap: `BOOTSTRAP_ADMIN_*`, `BOOTSTRAP_PILOT_*` (never hardcode)
- Communications: `COMMUNICATIONS_PROVIDER_MODE`, `COMMUNICATIONS_ENABLED_CHANNELS`, `COMM_DISPATCH_SECRET`
- MSG91 / SES / AWS
- WhatsApp / Meta: app secret, verify tokens, `WHATSAPP_REQUIRE_SIGNATURE=1`, `WHATSAPP_CERTIFICATION_ENVIRONMENT=staging|production`, Embedded Signup ids
- Portals: `PORTAL_CREDENTIALS_KEY`, `PORTAL_WEBHOOK_SECRET`
- Razorpay keys + webhook secret
- Feature flags: `ALLOW_DEMO_SEED=0` on production-like hosts

---

## Database requirements

- Postgres 14+ compatible
- Separate **staging** and **production** databases
- Apply both SQL `migrations/` (runtime) and `prisma migrate deploy` as used by deploy path
- Backup: daily automated snapshots + point-in-time if provider supports
- Size: start 10–20 GB SSD; monitor attachments table growth until Blob migration

## Redis requirements

- **Not mandatory** with current architecture  
- Optional later for rate-limit/cache if Postgres hotspots appear

## Storage requirements

- Short term: monitor `inbox_attachments.content_base64`
- Target: S3-compatible bucket + signed URLs; migrate upload API

## Worker / cron requirements

| Job | Endpoint / trigger | Cadence suggestion |
|-----|--------------------|--------------------|
| Campaign dispatch | `POST /api/webhooks/communications-dispatch` | Every 1–5 min |
| Automation process | Dealer/API or scheduled process | As needed / 1–5 min |
| Portal publish/webhook queues | Inline + sync-monitor retry | Event-driven |
| Meta insights | `/api/ads/insights` process_queue | Hourly if ads live |
| Stale job reclaim | Inside workers | On each worker run |

## Network / firewall / webhooks

- Public HTTPS for: `/api/webhooks/whatsapp`, Meta leads, portals, Razorpay, MSG91, SES/SNS, communications-dispatch  
- Allow Meta / Razorpay / AWS SNS IP ranges per provider docs  
- Enforce signature secrets in staging and production

## Domain & SSL

- Production app domain + optional dealer microsite wildcard or path `/site/[slug]`  
- SSL via Vercel  
- Staging subdomain e.g. `staging.example.com`

## Monitoring

- Uptime on `/api/health` and `/api/health?deep=1`  
- Alert on webhook 401 spikes, queue depth, wallet failures  
- WhatsApp: `/admin/whatsapp` evidence ledger

## Backup policy

- Daily DB backup, 7–30 day retention  
- Pre-migrate snapshot  
- Quarterly restore drill

## Scaling assumptions

- Start: Vercel Pro + Postgres 1–2 vCPU  
- Horizontal: rely on serverless concurrency; move attachments off DB before large media  
- Multi-tenant isolation is logical (account_id), not separate DBs per tenant

## Estimated monthly cost (assumptions — not a quote)

Assumptions: ~50 active dealers, modest campaign volume, staging + production.

| Item | Low (USD/mo) | High (USD/mo) | Notes |
|------|-------------:|-------------:|-------|
| Vercel Pro + usage | 20 | 150 | Bandwidth/functions |
| Managed Postgres | 15 | 80 | Staging + prod |
| Object storage + CDN | 5 | 40 | After migration |
| SES | 1 | 30 | Volume-based |
| MSG91 | 10 | 200 | SMS spend |
| Monitoring | 0 | 30 | Optional Sentry |
| Meta / Razorpay | 0 platform | variable | Ads paid by dealers at Meta |
| **Total platform infra** | **~50** | **~500** | Excludes SMS/ads media spend |

---

## Gaps vs current deployment

| Gap | Impact |
|-----|--------|
| No WhatsApp/Meta secrets on Vercel project (audited) | Live WA/Ads BLOCKED |
| No dedicated staging custom environment | Mixing risk |
| Cron secret not set | Dispatch returns 401 |
| S3 not configured | Falls back to local disk (not durable on serverless) — **set S3 on Vercel** |
| Communications channels fail-closed (`none`) | Expected until providers proven |
