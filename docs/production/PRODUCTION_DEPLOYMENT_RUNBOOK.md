# Production Deployment Runbook

**Date:** 2026-12-06  
**Do not execute production live-channel cutover without explicit approval.**

---

## Preconditions

1. Staging certification for each channel you will enable (see WhatsApp evidence ledger / provider matrix).  
2. Separate production Postgres + secrets.  
3. `ALLOW_DEMO_SEED=0`.  
4. Communications channels remain `none` until providers proven.  
5. Backup snapshot taken.

---

## Build & deploy (Vercel)

1. Ensure `main` is green for required test scripts.  
2. `git push origin main` (or promote preview → production in Vercel).  
3. Build uses `npm run build` per `vercel.json`.  
4. Run migrations: `npm run migrate` / `prisma migrate deploy` against **production** DB during a maintenance window (confirm which path ops uses — both tracks exist).  
5. Verify `/api/health` and `/api/health?deep=1`.  
6. Verify login as bootstrap admin (credentials from secret manager only).

---

## Post-deploy smoke (safe)

| Check | Expect |
|-------|--------|
| `/login` | Renders |
| `/api/health` | 200 |
| Super-admin `/admin` | Tenant list |
| Create/open demo tenant only if allowed | Prefer staging |
| Webhooks | Return controlled errors without secrets — do not send customer traffic yet |

---

## Enabling channels (ordered)

1. **CRM / listings / microsite** — lowest external risk.  
2. **Razorpay test → live** — with webhook secret.  
3. **SES / MSG91** — enable `COMMUNICATIONS_ENABLED_CHANNELS` gradually.  
4. **WhatsApp** — only after staging LIVE_CERTIFIED evidence.  
5. **Portals** — per partner approval; keep demo mode until feed/API confirmed.  
6. **Meta Ads** — only with spend approval; never auto-spend.

---

## Rollback

1. Vercel instant rollback to previous deployment.  
2. DB: restore from snapshot if migration issued (coordinate; avoid silent data loss).  
3. Disable channels via env (`COMMUNICATIONS_ENABLED_CHANNELS=none`, WA mode demo).  
4. Rotate webhook secrets if compromise suspected.

---

## Cron

`vercel.json` schedules `GET/POST /api/webhooks/communications-dispatch` every 5 minutes.

Set either:
- `COMM_DISPATCH_SECRET` (preferred; also send `x-sambhal-webhook-secret`), or
- `CRON_SECRET` (Vercel Cron Bearer token)

Worker uses Postgres `worker_leases` so overlapping runs skip with `lease_held`.

Manual:

```
POST https://<host>/api/webhooks/communications-dispatch
Header: x-sambhal-webhook-secret: <COMM_DISPATCH_SECRET>
```

---

## Contacts

| Role | Responsibility |
|------|----------------|
| DevOps | Hosting, DB, secrets, cron, DNS |
| Meta / provider admin | App review, WABA, ad accounts |
| Super admin | Tenant entitlements, wallet grants |
