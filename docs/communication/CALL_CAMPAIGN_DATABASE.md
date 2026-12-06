# Call Campaign Database

Migration: [`migrations/028_voice_campaigns.sql`](../../migrations/028_voice_campaigns.sql)

## Extensions to existing tables

- `leads.phone_consent`
- `communication_preferences.phone_opt_in`
- Channel CHECKs widened for `call` on `suppression_list`, `tenant_channels`, `provider_pricing`, `communication_usage`
- Seed price row: `call` / `outbound` / `IN`

## New tables

`voice_providers`, `voice_provider_credentials`, `voice_scripts`, `voice_ivr_flows`, `voice_campaigns`, `voice_campaign_audiences`, `voice_campaign_recipients`, `voice_agent_assignments`, `voice_calls`, `voice_call_events`, `voice_call_recordings`, `voice_call_dispositions`, `voice_followups`, `voice_usage_records`, `voice_webhook_events`, `voice_consent_records`

## Indexes

Tenant + campaign + status + phone + provider_call_id + idempotency keys as defined in the migration.

## Isolation

Every tenant-owned row includes `account_id`. Webhook processing maps `provider_call_id` → `voice_calls.account_id`.
