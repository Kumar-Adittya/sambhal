# Phase 9 — Production readiness (platform) status

Phase 9 subscription management + **9B hardening** + **9C final security certification** work is in tree.  
This checklist classifies honesty, not marketing.

| # | Area | Classification | Evidence / notes |
|---|---|---|---|
| 1 | Authn / authz consistency | **Implemented and verified** (local) | APIs return 401/403/404 JSON via `getApiDealerContext` / middleware; browser `/portal` still redirects. `npm run verify:phase9c-auth`. See [`PHASE9B_SECURITY_AUDIT.md`](./PHASE9B_SECURITY_AUDIT.md), [`PHASE9_FINAL_READINESS_REPORT.md`](./PHASE9_FINAL_READINESS_REPORT.md). |
| 2 | CSRF | **Implemented and verified** (local) | Origin/Referer allowlist in middleware; webhooks/public enquiry exempt. [`CSRF_PROTECTION.md`](./CSRF_PROTECTION.md). |
| 3 | Rate limiting | **Implemented but locally verified only** | In-memory policies; multi-instance limits documented. [`DISTRIBUTED_RATE_LIMITING.md`](./DISTRIBUTED_RATE_LIMITING.md). Edge/WAF still **Requires production configuration**. |
| 4 | PostgreSQL RLS | **Not implemented** | Assessed unsafe without connection-context refactor / PGlite constraints. [`POSTGRES_RLS_ASSESSMENT.md`](./POSTGRES_RLS_ASSESSMENT.md). App-level `account_id` isolation remains verified. |
| 5 | DB backup / restore | **Requires production configuration** | Runbook + local dump/restore drill done. Hosted automated backups not claimed. [`DATABASE_BACKUP_AND_RESTORE.md`](./DATABASE_BACKUP_AND_RESTORE.md). |
| 6 | Background jobs | **Implemented and verified** (local) | SKIP LOCKED + stale reclaim + tests (`test:phase9b`). |
| 7 | Monitoring / logging | **Requires production configuration** | Structured logs + `/api/health` shipped; APM/uptime/log drain manual. [`PRODUCTION_MONITORING.md`](./PRODUCTION_MONITORING.md). |
| 8 | Performance baseline | **Implemented but locally verified only** | `perf-baseline.ts` + pagination; no production capacity claim. |
| 9 | DPDP ops | **Implemented but locally verified only** + org/legal manual | Consent/DSAR helpers + playbook; counsel/DPO steps remain. |
| 10 | Hosted deploy / secrets | **Requires production configuration** | Not deployed in this pass. |

## Regression commands (Phase 9C)

```bash
BASE_URL=http://127.0.0.1:3851 npm run verify:phase9c-auth
BASE_URL=http://127.0.0.1:3851 npm run verify:phase9b-security
BASE_URL=http://127.0.0.1:3851 npm run verify:phase9-api
npm run test:phase9b
npm run test:phase9
npm run test:billing
npm run test:journeys
npm run lint
npm run build
```

## Explicit non-claims

- Do **not** claim full security certification or production go-live readiness while hosted backups, monitoring, WAF, and secrets remain unconfigured.
- Do **not** claim DB-enforced RLS isolation.
- Do **not** treat PGlite demo as production certification.
- Do **not** invent payment verification or load-test capacity.
