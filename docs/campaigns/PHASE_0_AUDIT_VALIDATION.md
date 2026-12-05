# Phase 0 audit validation

Date: 2026-12-05. This re-checks `PHASE_0_ARCHITECTURE_AUDIT.md` against the current repository after the communication module landed.

## Verdict

The audit matches the codebase. The recommended approach (extend `leads`, `marketing_campaigns`, Razorpay subscriptions, Meta Cloud API, and SQL jobs; do not add Express, Prisma runtime, Redis, or BullMQ) is correct. Phase 1 and later work should keep that constraint.

## Validated facts

| Claim in the audit | Actual code |
|---|---|
| Next.js App Router, not Express | `src/app/api/**/route.ts` |
| Runtime SQL is `src/lib/db.ts`, not Prisma client | No `@prisma/client` import under `src/` |
| Dual migration tracks | `migrations/*.sql` and `prisma/migrations/*` |
| Contacts = `leads` | No separate contacts table |
| Campaigns already exist | `marketing_campaigns`, `campaign_audience`, `007_campaign_messaging.sql` |
| WhatsApp is dealer-scoped | `wa_credentials` / `account_wa` keyed by `account_id` |
| Subscriptions exist without a message wallet | `subscription_plans`, `subscriptions`, Razorpay helpers |
| Jobs are SQL tables | `automation_jobs`, `portal_*_jobs`, `src/lib/jobs/recovery.ts` |
| No Redis / BullMQ dependency | Absent from `package.json` |
| Tenant id from session | `getApiDealerContext()` / `getApiSuperAdminContext()` |

## Capability matrix re-check

| Capability | Audit said | Validation |
|---|---|---|
| Multi-tenancy | Existing (app-level) | Confirmed. No RLS |
| Contacts | Existing (`leads`) | Confirmed |
| Campaigns | Existing / extend | Confirmed |
| SMS | Partial → adapter | Development verified only |
| WhatsApp | Existing Cloud API | Existing send path. Embedded Signup still missing |
| Email | Missing → adapter | Development verified only. Live SES blocked |
| Wallet | Missing → add | Added as `communication_wallets` |
| Subscriptions | Existing | Confirmed. Do not replace |
| Scheduler | Partial SQL | Confirmed. Do not add BullMQ on the PGlite path |
| Consent | Existing / tighten | SMS and email channel consent added. WhatsApp still had a general-consent fallback in the older campaign sender |

## Duplicated services

| Area | Finding | Action |
|---|---|---|
| SMS/email vs WhatsApp dispatch | Two senders: `communications/dispatch.ts` and `whatsapp/campaign-send.ts` | Keep both. Do not invent a third campaign engine. Align WhatsApp with wallet and `campaign_messages` |
| Welcome messaging | `automations/welcome.ts` and `communications/journey.ts` | Journey plans steps only. Welcome owns message copy and source eligibility. Do not merge into a second bot |
| Pricing | Seed rows in migration vs quote helper | Quote helper has no hardcoded price. Keep it that way |
| Usage tables | Spec name `usage_records` already means plan metrics | Message charges stay in `communication_usage` |

## Unnecessary dependencies

No Redis, BullMQ, MSG91 SDK, or AWS SES SDK was added. That is correct for this repository. Live SES remains blocked until an approved SES integration is added. Do not add those packages only to mark a phase complete.

## Database conflicts

| Risk | Status |
|---|---|
| Reusing `usage_records` for message charges | Avoided. New table is `communication_usage` |
| Campaign status check | Additive: `paused` allowed |
| Consent channel check | Additive: `sms` allowed |
| Unique audience indexes on `(campaign_id, lead_id)` and `(campaign_id, phone)` | Can fail on a dirty Postgres database that already has duplicate audience rows. Clean duplicates before migrate, or create the indexes after a one-time dedupe |
| Dual migration copies | `migrations/021_*.sql` and `prisma/migrations/20261205160000_*` must stay identical |

## Tenant isolation risks

1. Isolation remains query predicates on `account_id`. Forgetting the predicate is still a cross-tenant bug. RLS is intentionally not enabled yet.
2. Dealer communication APIs resolve the account from the session. They do not take a client `account_id`.
3. `POST /api/webhooks/communications-dispatch` can process every tenant. That is acceptable only while the shared secret is required.
4. Provider webhooks resolve the tenant from stored provider message ids or WhatsApp phone number ids. They must not trust a tenant id in the payload.
5. WhatsApp webhook signature verification is still optional until `WHATSAPP_APP_SECRET` (or `WHATSAPP_REQUIRE_SIGNATURE=1`) is set. Existing unsigned webhook fail-open behavior outside the new MSG91/SES routes remains a production risk.

## Breaking changes introduced by the communication work

1. `POST /api/campaigns` message launches require `confirm_launch: true`. Attribution campaign creates are unchanged.
2. SMS and email promotional sends no longer treat general `leads.consent` as enough.
3. Campaign audience uniqueness is stricter after migration 021.
4. Demo / mock acceptance is labeled accepted or `demo_simulated`, never delivered.

## Final architecture to implement against

```
Portal / Admin UI
  → existing /api/campaigns + /api/communications/*
  → session account_id
  → leads (contacts) + marketing_campaigns + campaign_audience
  → communications/{pricing,wallet,dispatch,audience,events}
  → providers: MSG91 | SES mock/live gate | existing Meta Cloud API
  → SQL batch dispatch (no BullMQ)
  → Razorpay subscriptions unchanged; wallet separate
```

Reusable modules to extend, not replace:

- `src/lib/campaigns.ts`
- `src/lib/whatsapp/cloud-api.ts`, `campaign-send.ts`, inbound webhook
- `src/lib/billing/*`
- `src/lib/privacy/consent.ts`
- `src/lib/automations/engine.ts`, `welcome.ts`
- `src/lib/jobs/recovery.ts`
- `src/lib/db.ts` `withTransaction`
- Portal campaigns UI and Radix components

Do not modify production host configuration, provider account settings, or live secrets as part of this plan.