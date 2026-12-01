# Phase 9B — Authentication & authorization audit

## Scope and honesty

This is a **deeper but not exhaustive** audit of protected API routes in this repository as of Phase 9B. Routes listed below were reviewed in source. Continuous review is required as new routes land.

Total API route modules reviewed: **54** under `src/app/api/**/route.ts`.

## Session model

- Cookie: `sambhal_session` (httpOnly, sameSite=lax, secure in production)  
- Server lookup: `auth_sessions` + `portal_users` (`getSessionUser`)  
- Logout deletes session row (`destroySession`)  
- Expired sessions deleted on read  
- Middleware only checks cookie **presence** for `/portal` and `/admin` UI; APIs enforce via `getDealerContext` / `requireSuperAdmin`  
- Dealer admins locked to `user.account_id` in `getCurrentAccount`  
- Super Admin may switch demo tenant via `sambhal_account_slug`

## Findings fixed in 9B

| ID | Severity | Finding | Fix |
|---|---|---|---|
| F1 | High | Public `POST /api/leads` accepted raw `account_id` without auth | Require session tenant or public `slug` resolution only |
| F2 | Medium | Public `POST /api/cta` trusted body `account_id` | Resolve via `slug` / path only |
| F3 | Medium | No global auth/enquiry rate limits | Named in-memory policies + 429 / Retry-After |
| F4 | Low | No correlation IDs | Middleware `x-request-id` |
| F5 | Low | No `/api/health` | Added |

## Route review matrix (summary)

| Area | Authn | Authz / tenancy | Entitlements | Rate limit | Notes |
|---|---|---|---|---|---|
| `/api/auth/*` | N/A / session | — | — | login/register/reset | Password reset delivery not fully implemented |
| `/api/leads`, `/api/listings*`, CRM | Session | `account_id` in queries | Listing create gates | dealer_api / enquiry | Public POST slug-only |
| `/api/inventory/csv` | Session | Tenant | `csv_import` 402 | csv_import | |
| `/api/ads`, `/api/whatsapp/bot` | Session | Tenant | Feature 402 | (bot has own limits) | |
| `/api/admin/*` | Session | Super Admin check | — | admin_api | |
| `/api/billing/*` | Session / webhook secret | Tenant or webhook verify | — | webhook helpers | |
| `/api/webhooks/*` | Shared secret / provider | Account hints headers only | — | webhook | Existing portal limits preserved |
| `/api/microsite` | Session | Tenant | — | — | Public site is RSC `/site/[slug]` |
| `/api/cta`, public enquiry | Public | Slug/path | — | public_microsite | |
| `/api/health` | Public | — | — | — | No secrets |

Phase **9C**: Unauthenticated protected APIs return **401 JSON** (middleware + `getApiDealerContext`). Browser `/portal` and `/admin` still redirect to `/login`.

## Cross-tenant tests

Automated: `scripts/verify-phase9b-security.ts` + existing `scripts/verify-phase9-api.ts`.

Covered:

- Unauthenticated access denied  
- Raw `account_id` lead injection blocked  
- Dealer A cannot load Dealer B listing by id  
- Dealer cannot call Super Admin feature APIs  
- Bogus session rejected on `/api/auth/me`  
- Login rate limit returns 429  

## Remaining gaps (do not claim closed)

- No Postgres RLS policies — tenancy is application-enforced (see [`POSTGRES_RLS_ASSESSMENT.md`](./POSTGRES_RLS_ASSESSMENT.md))  
- CSRF Origin checks shipped; synchronizer tokens still optional for multi-origin SPAs ([`CSRF_PROTECTION.md`](./CSRF_PROTECTION.md))  
- Team-member fine-grained RBAC beyond dealer_admin / super_admin is limited  
- Distributed rate limits need edge/WAF or shared store ([`DISTRIBUTED_RATE_LIMITING.md`](./DISTRIBUTED_RATE_LIMITING.md))  
- Full password-reset email flow not implemented (endpoint rate-limited stub only)

## Regression commands

```bash
npm run test:phase9c
BASE_URL=http://127.0.0.1:3851 npm run verify:phase9b-security
BASE_URL=http://127.0.0.1:3851 npm run verify:phase9c-auth
```
