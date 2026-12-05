# Implementation plan (final)

Validated against the repository on 2026-12-05. See `PHASE_0_ARCHITECTURE_AUDIT.md` and `PHASE_0_AUDIT_VALIDATION.md`.

## Goal

Add multi-channel campaign billing and dispatch on top of Sambhal. Do not rebuild CRM, auth, listings, microsites, or subscription checkout.

## Reusable module map

| Need | Reuse | Do not create |
|---|---|---|
| Contacts | `leads`, lead APIs, portal leads UI | Parallel contacts DB |
| Campaign shell | `marketing_campaigns`, `campaign_audience`, `/portal/campaigns`, `/api/campaigns` | Second campaign product |
| WhatsApp send | `src/lib/whatsapp/*` | Unofficial WhatsApp client or shared phone number |
| Consent ledger | `consent_records`, `communication_preferences`, `privacy/consent.ts` | Separate consent product |
| Subscriptions | `src/lib/billing/*`, Razorpay | Hardcoded plan prices |
| Money transactions | `withTransaction` in `db.ts` | Ad-hoc balance updates |
| Jobs | SQL queues + `jobs/recovery.ts` | BullMQ until Redis exists in deploy |
| Encryption | `encryptPortalCredentials` | New crypto stack |
| Auth / tenant | `getApiDealerContext`, `getApiSuperAdminContext` | Client-supplied tenant id |

## Fixed decisions

1. Tenant comes from the session only.
2. Message prices come from `provider_pricing` rows. Quotes fail closed when no row exists.
3. Wallet money is integer paise. Ledger rows are immutable inserts.
4. Provider acceptance is not delivery.
5. Ambiguous provider timeouts become `reconcile` and are not auto-retried.
6. SMS and email require channel consent. Promotional WhatsApp requires explicit WhatsApp opt-in, not general lead consent.
7. Tests and demo hosts use `COMMUNICATIONS_PROVIDER_MODE=mock`.
8. No Redis / BullMQ in this plan.
9. No production configuration changes in this workstream.
10. SMS, Email, and WhatsApp each keep separate Development Verified and Live Provider Verified statuses.

## Dependency order

```
0 Audit
 → 1 Schema + wallet + pricing + provider interface
 → 2 Audience on leads
 → 3 Campaign UI on existing portal page
 → 7 SQL dispatcher / scheduler   ┐
 → 8 Wallet reservation           ├── required before claiming channel complete
 → 10 Consent / suppression       ┘
 → 4 SMS adapter (dev verified; live blocked without MSG91 proof)
 → 5 Email adapter (dev verified; live blocked without SES proof)
 → 6 WhatsApp alignment (signature, campaign_messages, wallet; Embedded Signup blocked)
 → 9 Analytics from stored rows
 → 11 Journey planner foundation (no visual builder, no auto-send)
 → 12 QA evidence and remaining blockers
```

Phases 4–6 may develop adapters in parallel after 1, 7, 8, and 10 are stable enough to gate consent and money. Live verification stays blocked without credentials and a controlled send.

## Phase exit criteria

A phase is Complete only when:

1. Required behavior exists in code.
2. Automated tests cover the critical path for that phase.
3. Docs for that phase are updated.
4. `IMPLEMENTATION_PROGRESS.md` is updated.
5. No unresolved critical defect remains for that phase.

Live provider verification is never inferred from mock success.

## Explicit non-goals

- Second CRM or contact store
- Unofficial WhatsApp automation
- Real promotional sends in automated tests
- Production deployment or production config edits
- Hardcoded communication prices in application logic
- BullMQ / Redis introduction without an approved infrastructure change
