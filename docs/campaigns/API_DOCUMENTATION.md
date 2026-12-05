# API documentation

Dealer routes use the session account. They ignore any account id in the body. Admin routes require `super_admin`.

## Dealer

| Method | Path | Behavior |
|---|---|---|
| GET | `/api/communications/wallet` | Balance and recent ledger rows |
| GET | `/api/communications/status` | Campaign counts, channel counts, wallet, provider verification labels |
| POST | `/api/communications/estimate` | `{ channel, body, recipients }` priced from `provider_pricing` |
| POST | `/api/communications/audience` | `{ channel, filters }` preview on `leads` |
| GET/POST | `/api/communications/segments` | List or save a segment |
| POST | `/api/communications/dispatch` | `{ campaign_id }` processes that account's queued SMS or email |
| GET | `/api/communications/reports?campaign_id=` | CSV of `campaign_messages` for the session account |

`POST /api/campaigns` message creation now requires `confirm_launch: true`. Optional `quiet_start` and `quiet_end` are `HH:MM` in `Asia/Kolkata` unless `timezone` is sent. `PATCH /api/campaigns` accepts `pause`, `resume`, `cancel`, and `duplicate`.

## Admin

| Method | Path | Body |
|---|---|---|
| POST | `/api/admin/communications/wallet` | `account_slug`, `amount_inr`, `reason` |
| GET/POST | `/api/admin/communications/pricing` | New price version: `channel`, `category`, `destination`, `provider_paise`, `markup_paise`, `tax_bps`, `unit_label` |

A negative wallet adjustment fails with 409 when the balance would become negative.

## Webhooks

All three require header `x-sambhal-webhook-secret`. If the env secret is missing, the response is 401.

| Path | Secret env | Body |
|---|---|---|
| POST `/api/webhooks/msg91` | `MSG91_WEBHOOK_SECRET` | `event_id`, `message_id`, `status` |
| POST `/api/webhooks/ses` | `SES_WEBHOOK_SECRET` | `event_id`, `message_id`, `status` |
| POST `/api/webhooks/communications-dispatch` | `COMM_DISPATCH_SECRET` | Processes due SMS and email campaigns |

The tenant for a provider event is the account that owns the stored `provider_message_id`. An account id in the webhook body is not used.

`POST /api/webhooks/whatsapp` verifies `X-Hub-Signature-256` when `WHATSAPP_APP_SECRET` is set. Set `WHATSAPP_REQUIRE_SIGNATURE=1` to reject unsigned posts even when the secret is missing.

## Status values

`delivered`, `read`, `failed`, `bounced`, `complained`, `open`, and `click` are recognized. A repeated `event_id` does not change counts again. A later `delivered` does not downgrade a `read`. Bounce and complaint add a suppression row. Failed, bounced, and complained events release the reserved amount once.
