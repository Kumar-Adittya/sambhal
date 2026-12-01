# Phase 9C — Final security & production readiness report

**Branch:** `cursor/phase8-real-estate-2308`  
**Base commit before 9C:** `0eb0acc` (Phase 9B)  
**Scope:** API auth consistency, CSRF, RLS assessment, distributed rate-limit readiness, regression suite, certification classification.  
**Deployed:** No (explicitly out of scope).

---

## Executive classification

| Area | Classification |
|---|---|
| API auth JSON consistency (401/403/404) | Implemented and verified |
| Browser login redirects for `/portal` `/admin` | Implemented and verified |
| CSRF (Origin/Referer) for mutating APIs | Implemented and verified |
| In-memory rate limiting | Implemented but locally verified only |
| Distributed / multi-instance rate limits | Requires production configuration (WAF/edge or shared store later) |
| PostgreSQL RLS | Not implemented (see assessment) |
| App-level tenant isolation | Implemented and verified |
| Feature entitlement enforcement (server) | Implemented and verified |
| Background job reclaim / SKIP LOCKED | Implemented and verified |
| Structured logging + `/api/health` | Implemented and verified (local); external APM Requires production configuration |
| Database backups (hosted automation) | Requires production configuration |
| Performance capacity / prod load | Implemented but locally verified only (baseline only) |
| DPDP legal/org readiness | Partial — code helpers Implemented; legal/ops manual = Requires production configuration |
| Password-reset email delivery | Not implemented (rate-limited stub only) |
| Security certification / go-live | **Blocker before launch** until prod config items below are completed |

---

## What changed in 9C

1. **`getApiDealerContext` / `getApiSuperAdminContext`** — API routes return JSON errors instead of `/login` redirects; pages keep `getDealerContext()` redirects.  
2. **Middleware** — unauthenticated protected `/api/*` → `401 {"error":"unauthorized"}`; CSRF Origin checks; correlation id.  
3. **CSRF module** — documented exemptions for webhooks, public enquiry, auth.  
4. **RLS** — assessment only; no policies enabled.  
5. **Docs** — CSRF, RLS assessment, distributed rate limiting, updated readiness + this report.  
6. **Tests** — `verify:phase9c-auth`, CSRF unit tests; 9B security script expects 401/403.

---

## Evidence — automated results (this pass)

| Command | Result |
|---|---|
| `npm run verify:phase9c-auth` | PASS (browser redirect, API 401, CSRF 403, admin 403, cross-tenant 404) |
| `npm run verify:phase9b-security` | PASS |
| `npm run verify:phase9-api` | PASS (`ok: true`, 10 verification keys) |
| `npm run test:phase9b` | PASS (15 tests) |
| `npm run test:phase9` | PASS (13 tests) |
| `npm run test:billing` | PASS (23 tests) |
| `npm run test:journeys` | PASS (5 tests) |
| `npm run lint` | PASS (0 errors; 1 pre-existing hooks warning in `nav-progress.tsx`) |
| `npm run build` | PASS |

Environment: local Next.js + PostgreSQL `sambhal` on this agent VM. **Not** a hosted staging/production certificate.

---

## Known limitations

- Tenancy is application-enforced; **no RLS**.  
- Rate limits are **per process**; N replicas ≈ N× budget unless edge/WAF added.  
- CSRF relies on Origin/Referer (+ optional `X-Requested-With`); no synchronizer token yet.  
- Full password-reset email flow not built.  
- Fine-grained team RBAC beyond `dealer_admin` / `super_admin` is limited.  
- External monitoring, secrets rotation, and hosted backups are ops work.

---

## Remaining manual actions before launch (blockers)

1. Provision production Postgres; enable **provider automated backups + PITR**; complete restore drill on staging.  
2. Configure secrets (`PORTAL_*`, WhatsApp/Meta, `TRUST_PROXY`, `APP_ORIGIN` / `CSRF_ALLOWED_ORIGINS`).  
3. Wire uptime on `/api/health`, log drain, error tracking.  
4. Enable CDN/WAF rate limits for auth/enquiry endpoints.  
5. Rotate demo passwords; review Super Admin accounts.  
6. Legal/DPDP: notices, DPO/process, vendor DPAs.  
7. Staging soak + approval — then deploy (out of scope for this agent pass).

---

## Documents index

| Doc | Purpose |
|---|---|
| [`PHASE9_PRODUCTION_READINESS.md`](./PHASE9_PRODUCTION_READINESS.md) | Living checklist |
| [`PHASE9B_SECURITY_AUDIT.md`](./PHASE9B_SECURITY_AUDIT.md) | Route audit matrix |
| [`CSRF_PROTECTION.md`](./CSRF_PROTECTION.md) | CSRF design |
| [`POSTGRES_RLS_ASSESSMENT.md`](./POSTGRES_RLS_ASSESSMENT.md) | Why RLS deferred + plan |
| [`DISTRIBUTED_RATE_LIMITING.md`](./DISTRIBUTED_RATE_LIMITING.md) | Multi-instance rate limits |
| [`PRODUCTION_MONITORING.md`](./PRODUCTION_MONITORING.md) | Logging / health / external tools |
| [`DATABASE_BACKUP_AND_RESTORE.md`](./DATABASE_BACKUP_AND_RESTORE.md) | Backup runbook |
| [`DPDP_OPERATIONAL_PLAYBOOK.md`](./DPDP_OPERATIONAL_PLAYBOOK.md) | DSAR ops |

---

## Stop point

Phase 9C implementation and local verification are complete. **Awaiting human approval** before any production deploy or Phase 10.
