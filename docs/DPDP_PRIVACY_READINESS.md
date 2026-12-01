# DPDP privacy readiness

Phase 8 adds ledger and preference tables to support India’s Digital Personal Data Protection (DPDP) operational readiness for property-dealer CRM. This is **readiness scaffolding**, not a legal certification or complete compliance program.

## Consent records

Table `consent_records` (`src/lib/privacy/consent.ts` → `recordConsent`):

- Subject: optional `lead_id`, `subject_mobile`, `subject_email`
- `purpose` (e.g. `property_enquiry`, `marketing_communication`)
- `channel`: `website` | `whatsapp` | `meta_ads` | `phone` | `email` | `portal` | `manual` | `other`
- `granted` boolean, `source`, `policy_version` (default `v1`), `meta` JSON
- Append-only style inserts — history via `getConsentHistory(accountId, leadId)`

Writers include Meta Ads lead ingest and explicit opt-out flows.

## Communication preferences

Table `communication_preferences` unique on `(account_id, mobile)`:

- `whatsapp_opt_in`, `sms_opt_in`, `email_opt_in`, `ads_opt_in`
- Updated when consent is recorded for matching channels (channel-specific flags only)

## Opt-out

`recordOptOut`:

1. Inserts a consent row with `granted=false`, purpose `marketing_communication`
2. Upserts `wa_opt_outs` for WhatsApp send suppression

Outbound WhatsApp automations/campaigns must continue to honor `wa_opt_outs` and lead consent flags (see [`WHATSAPP_INTEGRATION.md`](./WHATSAPP_INTEGRATION.md)).

## Retention

Table `data_retention_policies` (per account, created via `ensureRetentionPolicy`):

| Field | Default |
|---|---|
| `lead_retention_days` | 730 |
| `conversation_retention_days` | 365 |
| `consent_retention_days` | 2555 (~7 years) |
| `auto_delete_enabled` | `false` |

Defaults document intended retention windows; automated purge jobs are **not** asserted as running in V1 unless separately enabled.

## Privacy audit logs

Table `privacy_audit_logs`: `action`, optional `entity_type` / `entity_id`, `detail` JSON, `actor_user_id`, timestamp.

`recordConsent` writes `consent_recorded` entries. Additional privacy actions should append here rather than mutate consent history silently.

## No profiling

V1 does **not** build behavioral profiles, interest graphs, or lead scores for targeting:

- Lead scoring disabled (`src/lib/scoring.ts` stub)
- Consent/preferences support communication lawfulness, not lookalike or psychographic profiling
- Historical `leads.score*` columns are unused and flagged deprecated in migration `014`

Any future buyer-intelligence features require separate legal and product review outside V1 scope ([`PRODUCT_V1_SCOPE.md`](./PRODUCT_V1_SCOPE.md)).

## UI ownership

Privacy/settings visual redesign is owned by **Naman Rampal / Claude**. Backend tables and helpers above are the Phase 8 contract.
