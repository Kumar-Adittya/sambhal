# Phase 9 — Production readiness (platform) status

The **subscription-management addition** (manual requests, payments, tenant entitlements) is implemented and verified.  
The **original Phase 9 production-readiness scope** below is **not complete**. This document is the living checklist.

| # | Area | Status | Evidence / notes |
|---|---|---|---|
| 1 | Authentication & tenant-isolation security audit | **Partial** | Cookie sessions (`sambhal_session`), dealers locked to `account_id`, Super Admin gates on admin APIs. Cross-tenant cancel/list isolation verified via HTTP API (`scripts/verify-phase9-api.ts`). Remaining: systematic audit of every mutating route, CSRF review, session fixation/hardening checklist, RLS at DB layer (not present). |
| 2 | API security & rate limiting | **Partial** | Portal webhooks / lead ingest have rate limits. WhatsApp bot has per-minute limits. **No** global API rate limit / WAF rules for portal/billing/admin APIs yet. Entitlement gates return 402 (hardened so demo no longer bypasses CSV/Ads/Bot). |
| 3 | Database backup & restoration | **Not done** | No automated backup job, restore drill, or documented RPO/RTO for production Postgres. Checklist only (see below). |
| 4 | Background-job recovery | **Partial** | Portal distribution dead-letter / retry exists (Phase 5). WhatsApp campaign queue processes with failure paths. No unified job runner health dashboard or crash-recovery SLOs for all queues. |
| 5 | Production monitoring & logging | **Not done** | No centralized APM/error tracking (Sentry/OTEL) wired for this app. Structured request logging / metrics dashboards not production-complete. |
| 6 | Performance & load testing | **Not done** | No load-test suite or published baseline (p95 latency, concurrent dealers). |
| 7 | DPDP operational readiness | **Partial** | Consent ledger, opt-outs, retention tables (Phase 8). Missing: operational playbooks for DSARs, deletion workflows end-to-end, retention job scheduling in production. |
| 8 | Production environment & deployment checklist | **Partial** | See checklist below. Migrate path verified on local Postgres. Hosted deploy / secrets / health probes not fully certified in this environment. |

## Verified in this pass (subscription addition + security smoke)

1. `npm run migrate` applied `015_phase9_manual_subscriptions.sql` on PostgreSQL; row present in `schema_migrations`.
2. Two dealers (`aura-estates`, `nestfind`): request isolation, cross-tenant cancel blocked, approve one leaves the other pending; feature override on Aura does not affect Nest; HTTP CSV/Ads enforcement.
3. Temporary override expiry and subscription suspension enforced on **live API requests** (`/api/admin/features`, `/api/inventory/csv`, `/api/ads`, `/api/admin/subscription-requests`).

Command:

```bash
DATABASE_URL=postgresql://… npm run migrate
DATABASE_URL=postgresql://… npx tsx scripts/seed-pg.ts   # if empty DB
DATABASE_URL=postgresql://… npx next dev -p 3851 -H 127.0.0.1
BASE_URL=http://127.0.0.1:3851 npx tsx scripts/verify-phase9-api.ts
```

## Backup & restore checklist (not automated yet)

- [ ] Nightly logical backup (`pg_dump`) or managed provider PITR enabled
- [ ] Backup encryption + offsite retention ≥ 7 days
- [ ] Quarterly restore drill into a disposable database
- [ ] Documented rollback: migrate forward-only; restore + re-migrate if needed
- [ ] Verify `schema_migrations` after restore

## Deployment checklist (minimum)

- [ ] `DATABASE_URL` / `DATABASE_URL_UNPOOLED` on Postgres (not PGlite)
- [ ] `npm run migrate` in release pipeline before traffic
- [ ] Secrets: `PORTAL_CREDENTIALS_KEY`, `PORTAL_WEBHOOK_SECRET`, WhatsApp/Meta tokens as needed
- [ ] Super Admin accounts reviewed; demo passwords rotated out of production
- [ ] HTTPS + secure cookies (`NODE_ENV=production`)
- [ ] Health endpoint / uptime check
- [ ] Error tracking + log drain

## Explicit non-claims

- Do **not** mark Phase 9 production-readiness complete until rows 1–8 above are Done with evidence.
- Do **not** treat PGlite local demo as production certification.
- Do **not** invent payment verification or monitoring green status.
