# Phase 9 report — Manual subscription management & tenant entitlements

## Summary

Phase 9 adds a **manual subscription request → Super Admin review → payment verification → approval** workflow, plus a **tenant-level feature entitlement system** that can override plan defaults (enable/disable, numeric limits, temporary expiry). Requests never auto-activate features.

Existing Phase 7 Razorpay/demo checkout remains available; Phase 9 is additive and does not implement online payment collection.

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
| Docs | Done |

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

1. Apply migration `015` (auto on PGlite; `npm run migrate` on Postgres).
2. Sign in as Super Admin to use `/admin/subscriptions` and `/admin/entitlements`.
3. Dealers submit requests from `/portal/billing`.
4. Record offline payments manually; do not fabricate verification.

## Not in scope

- Razorpay checkout changes / online collection for requests
- UI redesign
- Phase 10
- Automatic data deletion on expiry
