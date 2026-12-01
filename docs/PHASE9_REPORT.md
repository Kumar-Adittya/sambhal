# Phase 9 report — Manual subscription management & tenant entitlements

## Summary

The **subscription-management addition** is complete: a **manual subscription request → Super Admin review → payment verification → approval** workflow, plus a **tenant-level feature entitlement system** (enable/disable, numeric limits, temporary expiry). Requests never auto-activate features.

The **original Phase 9 production-readiness platform scope** (auth audit, global rate limits, backups, job recovery, monitoring, load tests, DPDP ops, deploy checklist) is **not complete** — see [`PHASE9_PRODUCTION_READINESS.md`](./PHASE9_PRODUCTION_READINESS.md).

Existing Phase 7 Razorpay/demo checkout remains available; this addition does not implement online payment collection.

## Delivered

| Area | Status |
|---|---|
| Dealer plan compare + subscription requests | Done |
| Super Admin request queue, approve/reject | Done |
| Manual payment recording + verification | Done |
| Tenant feature overrides (inherit/enable/disable/limit) | Done |
| Temporary overrides with `expires_at` | Done |
| Central entitlement service | Done |
| Lifecycle: pending / active / expiring_soon / expired / suspended / cancelled | Done |
| Audit log with previous/new values | Done |
| Tests (`npm run test:phase9`) | Done |
| Postgres migrate `015` + HTTP API verify (2 tenants) | Done |
| Docs | Done |
| Platform production-readiness (auth/rate-limit/backup/…) | **Not complete** — see `PHASE9_PRODUCTION_READINESS.md` |

## Changed files (high level)

- `migrations/015_phase9_manual_subscriptions.sql`
- `src/lib/billing/tenant-entitlements.ts` — `canUseFeature`, `getFeatureLimit`, `checkFeatureLimit`, `getTenantEntitlements`
- `src/lib/billing/subscription-requests.ts` — request + payment + lifecycle
- `src/lib/billing/audit.ts`
- `src/lib/billing/entitlements.ts` / `feature-governance.ts` — unified on tenant entitlements
- `src/lib/db.ts` — `withTransaction`
- APIs: `/api/billing/requests`, `/api/admin/subscription-requests`, `/api/admin/features`
- UI: portal billing request form; `/admin/subscriptions`; `/admin/entitlements`
- Tests: `src/lib/billing/__tests__/phase9.integration.test.ts`
- Docs: this file, `SUBSCRIPTION_MANAGEMENT.md`, `TENANT_FEATURE_ENTITLEMENTS.md`

## Access policy (expired / suspended)

- **Preserved:** listings, leads, brands, projects, conversations, historical billing.
- **Blocked:** gated mutations (new listings over limit, multi-brand creates, ads, bot, CSV, automations) while lifecycle is expired/suspended/cancelled.
- **Readable:** CRM, inventory, microsite content remain available for the dealer to manage existing work.

## Manual setup

1. Apply migration `015` on Postgres: `DATABASE_URL=… npm run migrate` (verified; recorded in `schema_migrations`).
2. Seed if empty: `DATABASE_URL=… npx tsx scripts/seed-pg.ts`.
3. HTTP verification: run app against Postgres, then `BASE_URL=… npx tsx scripts/verify-phase9-api.ts`.
4. Sign in as Super Admin for `/admin/subscriptions` and `/admin/entitlements`.
5. Dealers submit requests from `/portal/billing`.
6. Record offline payments manually; do not fabricate verification.

## Verification results (this environment)

| Check | Result |
|---|---|
| `npm run migrate` includes `015_phase9_manual_subscriptions.sql` | Pass |
| Tables `subscription_requests`, `manual_payment_records`, `subscription_audit_logs`; `expires_at` on overrides | Pass |
| Two-dealer request isolation + cross-tenant cancel blocked | Pass (HTTP) |
| Approve Aura leaves Nest pending | Pass (HTTP) |
| Feature override isolation (CSV 402 on Aura, Nest OK) | Pass (HTTP) |
| Temporary expiry falls back to plan; temp enable allows Ads API | Pass (HTTP) |
| Suspension blocks CSV/Ads APIs; peer tenant unaffected; reactivate OK | Pass (HTTP) |
| Demo bypass of CSV/Ads/Bot entitlements removed | Pass |

## Not in scope

- Razorpay checkout changes / online collection for requests
- UI redesign
- Phase 10
- Automatic data deletion on expiry
