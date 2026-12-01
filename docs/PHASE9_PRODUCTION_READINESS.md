# Phase 9 — Production readiness (platform) status

The **subscription-management addition** (manual requests, payments, tenant entitlements) is implemented and verified.  
**Phase 9B** closes the platform hardening gaps below with code, tests, and runbooks. Items still marked Partial retain explicit residual risk.

| # | Area | Status | Evidence / notes |
|---|---|---|---|
| 1 | Authentication & tenant-isolation security audit | **Partial → improved** | Route matrix + fixes in [`PHASE9B_SECURITY_AUDIT.md`](./PHASE9B_SECURITY_AUDIT.md). Public lead/CTA no longer trust raw `account_id`. HTTP regression: `scripts/verify-phase9b-security.ts`. Remaining: CSRF tokens, DB RLS, consistent JSON 401, full password-reset delivery. |
| 2 | API security & rate limiting | **Partial → improved** | Named in-memory policies (`src/lib/security/rate-limit.ts`) on login/register/reset, enquiry, microsite CTA, CSV, dealer/admin APIs; portal webhook limits preserved. 429 + `Retry-After`. Multi-instance limits documented in [`PRODUCTION_MONITORING.md`](./PRODUCTION_MONITORING.md). |
| 3 | Database backup & restoration | **Documented** | [`DATABASE_BACKUP_AND_RESTORE.md`](./DATABASE_BACKUP_AND_RESTORE.md). Local dump/restore drill when Postgres available. Hosted automated backups **not** claimed. |
| 4 | Background-job recovery | **Partial → improved** | `FOR UPDATE SKIP LOCKED` claim; `reclaimStaleJobs`; exponential automation backoff; tests in `src/lib/jobs/__tests__/recovery.integration.test.ts`. |
| 5 | Production monitoring & logging | **Partial → improved** | Structured logger, `x-request-id`, `/api/health`, auth/rate-limit/job logs. External APM/uptime still manual — [`PRODUCTION_MONITORING.md`](./PRODUCTION_MONITORING.md). |
| 6 | Performance & load testing | **Baseline established** | `scripts/perf-baseline.ts` + [`PERFORMANCE_BASELINE.md`](./PERFORMANCE_BASELINE.md). Lead/listing queries paginated. No production capacity claim. |
| 7 | DPDP operational readiness | **Partial → improved** | Consent/opt-out existing; DSAR export/erasure helpers + [`DPDP_OPERATIONAL_PLAYBOOK.md`](./DPDP_OPERATIONAL_PLAYBOOK.md). Legal/org steps remain manual; no V2. |
| 8 | Production environment & deployment checklist | **Partial** | See checklist. Migrate path verified on local Postgres. Hosted deploy not certified here. |

## Verified in Phase 9 (subscription) + 9B hardening

1. `npm run migrate` through `015_phase9_manual_subscriptions.sql` on PostgreSQL.  
2. Two-dealer isolation + entitlement/suspension HTTP checks (`scripts/verify-phase9-api.ts`).  
3. Phase 9B security HTTP checks (`scripts/verify-phase9b-security.ts`).  
4. Rate-limit unit tests; job recovery integration tests.  
5. Local backup/restore drill procedure (see backup doc).

```bash
DATABASE_URL=postgresql://… npm run migrate
DATABASE_URL=postgresql://… npx tsx scripts/seed-pg.ts
DATABASE_URL=postgresql://… npx next dev -p 3851 -H 127.0.0.1
BASE_URL=http://127.0.0.1:3851 npx tsx scripts/verify-phase9-api.ts
BASE_URL=http://127.0.0.1:3851 npx tsx scripts/verify-phase9b-security.ts
env -u DATABASE_URL npm run test:phase9b
BASE_URL=http://127.0.0.1:3851 npx tsx scripts/perf-baseline.ts
```

## Backup & restore checklist

- [x] Documented `pg_dump` / restore / PITR / encryption / retention  
- [ ] Hosted automated backups enabled (provider console — manual)  
- [ ] Quarterly restore drill recorded for production project  
- [x] Local restore drill procedure defined (and run when local Postgres present)

## Deployment checklist (minimum)

- [ ] `DATABASE_URL` on Postgres (not PGlite)  
- [ ] `npm run migrate` in release pipeline  
- [ ] Secrets: `PORTAL_CREDENTIALS_KEY`, `PORTAL_WEBHOOK_SECRET`, WhatsApp/Meta as needed  
- [ ] `TRUST_PROXY=true` behind reverse proxies  
- [ ] Super Admin reviewed; demo passwords rotated  
- [ ] HTTPS + secure cookies  
- [ ] Uptime on `/api/health`  
- [ ] Error tracking + log drain  

## Explicit non-claims

- Do **not** mark production-readiness “complete” while rows above remain Partial or hosted backups/monitoring are unconfigured.  
- Do **not** treat PGlite as production certification.  
- Do **not** invent payment verification, APM green status, or load-test capacity.
