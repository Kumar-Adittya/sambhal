# Database schema

New objects are in migration 021. Existing CRM objects stay in place.

## Mapping from the requested names

| Requested | Stored as |
|---|---|
| contacts | `leads` |
| contact_tags | Not created. Leads have no tag table |
| contact_consents | `consent_records` and `communication_preferences` |
| audience_segments | `audience_segments` |
| campaigns | `marketing_campaigns` |
| campaign_recipients | `campaign_audience` |
| campaign_messages | `campaign_messages` |
| message_templates | `campaign_message_templates` and `wa_message_templates` |
| template_approvals | Existing `wa_message_templates.status` |
| message_logs | `campaign_messages` |
| message_events | `message_events` |
| webhook_events | `message_events` |
| suppression_lists | `suppression_list` |
| provider_pricing | `provider_pricing` |
| subscriptions | Existing subscription tables |
| wallets | `communication_wallets` |
| wallet_transactions | `wallet_transactions` |
| usage_records | Existing subscription `usage_records`. Message charges are `communication_usage` |
| audit_logs | `privacy_audit_logs` for wallet adjustments and consent |

## Wallet

`amount_paise` is signed. Credits and releases are positive. Reservations are negative. `balance_after_paise` is the balance after that row. The wallet check constraint rejects a negative balance.

## Pricing

Lookup:

```sql
select *
from provider_pricing
where channel = $1 and category = $2 and destination = $3
  and effective_from <= now()
order by effective_from desc, created_at desc
limit 1;
```

Seed rows, in paise, are starting data an admin can replace:

| Channel | Category | Provider | Markup | Tax |
|---|---|---|---|---|
| sms | promotional | 15 per segment | 5 | 1800 bps |
| email | transactional | 20 per message | 5 | 1800 bps |
| whatsapp | template | 50 per message | 10 | 1800 bps |

These are not a vendor contract. Insert a newer row to change them.

## Messages

`campaign_messages.status` moves through `reserved`, `calling`, `accepted`, `delivered`, `read`, `failed`, `bounced`, `complained`, and `reconcile`.

`simulated = true` means the mock adapter accepted the message. That row must not be reported as delivered until a webhook says so.

Audience status stays inside the existing check: `pending`, `queued`, `sent`, `failed`, `skipped`, `demo_simulated`. Mock acceptance uses `demo_simulated`.

## Indexes and uniqueness

- One wallet transaction per `(account_id, idempotency_key)`.
- One campaign message per `(account_id, idempotency_key)`.
- One webhook event per `(provider, external_event_id)`.
- One suppression row per `(account_id, channel, address)`.
- One audience lead per campaign when `lead_id` is set.
- One audience phone per campaign when the phone is present.
