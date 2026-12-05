# Phase 1 — Database and backend

Status: Complete after audit validation (`PHASE_0_AUDIT_VALIDATION.md`).

Migration: `migrations/021_communication_platform.sql`.

The same SQL is copied to `prisma/migrations/20261205160000_communication_platform/migration.sql`. Runtime migration uses `migrations/` through PGlite and `scripts/migrate.mjs`.

## Tables added

| Table | Purpose |
|---|---|
| `communication_providers` | msg91 and amazon_ses are central. meta_whatsapp is dealer-owned |
| `provider_accounts` | Non-secret provider config. `secret_ref` names an env var and does not store the secret |
| `tenant_channels` | Per-dealer channel status |
| `provider_pricing` | Versioned provider paise, markup paise, and tax basis points |
| `communication_wallets` | One balance per account. Balance cannot be negative |
| `wallet_transactions` | Insert-only ledger with `(account_id, idempotency_key)` unique |
| `campaign_messages` | One dispatch attempt per recipient, provider id, simulated flag, cost |
| `communication_usage` | Provider, markup, tax, and total for an accepted message |
| `message_events` | Webhook dedupe on `(provider, external_event_id)` |
| `suppression_list` | Bounce and complaint addresses |
| `audience_segments` | Saved lead filters |

`usage_records` was not reused. It already stores subscription metric counters.

## Columns added

- `leads.sms_consent`, `leads.email_consent`
- `marketing_campaigns.options`, `estimated_cost_paise`, `actual_cost_paise`
- Campaign status `paused`
- Consent channel `sms`

## Rules

- Dealer routes resolve the account with `getApiDealerContext()`.
- Wallet changes run in `withTransaction` and lock the wallet row with `FOR UPDATE`.
- A repeated idempotency key returns the existing balance and does not move money again.
- Seed prices are rows, not constants in `quoteUsage`. If no effective row exists, the estimate returns `pricing_not_configured`.
- Timestamps use `timestamptz`.

## Not done

Postgres RLS is not enabled. The app connects as a role that owns the tables, so RLS without a separate role and policies would not isolate tenants. Isolation stays in the query predicates.
