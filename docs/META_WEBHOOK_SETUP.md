# Meta Lead Ads webhook setup (Phase 9E Release A)

Endpoint: `GET|POST /api/webhooks/meta/leads`

## App Dashboard configuration

1. Meta App → **Webhooks** → subscribe to the **Page** object.
2. Callback URL: `https://{your-domain}/api/webhooks/meta/leads`
3. Verify token: value of `META_LEAD_WEBHOOK_VERIFY_TOKEN` (falls back to `WHATSAPP_WEBHOOK_VERIFY_TOKEN` if unset).
4. Subscribe the app-level field **`leadgen`**. App-level and Page-level subscriptions must both include `leadgen` for events to deliver.

## Page install (dealer action)

After live OAuth + Page selection, dealer clicks **Subscribe leadgen** in Ads manager.

Server calls the official edge:

`POST /{page-id}/subscribed_apps` with `subscribed_fields=leadgen` using the **Page access token**.

Status tracking:

| Status | Meaning |
| --- | --- |
| `not_subscribed` | No successful subscribe for this Page asset |
| `pending` | Request sent / awaiting confirmation |
| `subscribed` | Meta returned success and/or read-back confirmed `leadgen` |
| `error` | Graph error recorded on the asset |
| `unsubscribed` | Explicit unsubscribe or disconnect |

Sambhal does **not** mark webhooks active until Meta confirms (`success: true` and/or subscribed_apps read-back).

Unsubscribe: `DELETE /{page-id}/subscribed_apps`.

## Verification (GET)

Meta sends `hub.mode=subscribe`, `hub.verify_token`, `hub.challenge`. Handler echoes the challenge only when the verify token matches.

## Signature verification (POST)

When `META_APP_SECRET` is configured, requests must include a valid `X-Hub-Signature-256` HMAC of the raw body. Invalid signatures → `401`.

Without an app secret (local demo), signatures are not required so CRM demo attribution keeps working. Production must set the secret.

## Tenant resolution

Never trusts `account_id` from the payload.

1. Prefer selected `meta_ad_assets` rows (`asset_type=page`, `selected=true`).
2. Fall back to `meta_ad_connections.facebook_page_id` (includes demo Page mapping).

## Deduplication & CRM attribution

- Unique index on `(account_id, external_lead_id)` for `meta_ad_lead_events`.
- `ingestMetaAdLead` returns `duplicate: true` without creating a second CRM lead.
- Leads keep `source` / `source_channel` = `meta_ads` with existing attribution fields.

## Rate limiting

`webhook` policy via `enforceRateLimit` on the public POST handler.

## Demo separation

Demo ingest (`POST /api/ads` action `ingest_lead`) does not create Meta webhook subscriptions and must not be presented as a live subscription success.
