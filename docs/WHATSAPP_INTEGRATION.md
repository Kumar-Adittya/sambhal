# WhatsApp Business Cloud API integration

## Overview

Sambhal uses the **official Meta WhatsApp Business Cloud API** only. Demo mode simulates outbound messages locally with delivery status `demo_simulated` and **never** marks messages as delivered or read without Meta confirmation.

## Required Meta credentials

| Credential | Where stored | Notes |
|---|---|---|
| Access token | `wa_credentials.access_token_encrypted` | AES-GCM (`v1:…`), server-only |
| Phone Number ID | `account_wa` / `wa_credentials` | Business phone number ID |
| WhatsApp Business Account ID (WABA) | `account_wa` / `wa_credentials` | WABA id |
| Webhook verify token | `wa_credentials.webhook_verify_token_encrypted` | Must match Meta app webhook |
| App secret (optional) | `wa_credentials.app_secret_encrypted` | For signature verification (future hardening) |

Environment fallbacks (single-tenant deploy):

- `WHATSAPP_ACCESS_TOKEN` (legacy mock path only)
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
- `WHATSAPP_GRAPH_VERSION` (default `v21.0`)
- `PORTAL_CREDENTIALS_KEY` (encryption key shared with portal credentials)

## Onboarding

1. Open `/portal/whatsapp`.
2. Enter Phone Number ID, WABA ID, access token, webhook verify token.
3. Save — secrets are encrypted; the UI only shows a token hint.
4. Run **Test connection** — live Connected requires a successful Graph API GET on the phone number ID.
5. In Meta Developer Console, subscribe the webhook to:
   - Callback URL: `https://<host>/api/webhooks/whatsapp`
   - Verify token: same as stored verify token
   - Fields: `messages` (includes statuses)

## Webhook

- `GET /api/webhooks/whatsapp` — hub challenge verification
- `POST /api/webhooks/whatsapp` — inbound messages, media metadata, delivery statuses, STOP opt-out

Account resolution uses `phone_number_id` → `account_id` (tenant isolation). Unknown phone number IDs are acknowledged but not stored under another tenant.

## Sending rules

1. Check `wa_opt_outs`.
2. Check lead `whatsapp_consent` / `consent` for automations and campaigns.
3. Demo / incomplete credentials → `demo_simulated` (logged, not delivered).
4. Live + `connection_status=connected` → Graph API `/{phone-number-id}/messages`.
5. Only statuses returned by Meta (`sent`, `delivered`, `read`, `failed`) update delivery.

## Inbox

`/portal/inbox` supports filters (all / unassigned / mine / unread / follow-up), statuses (open / pending / assigned / resolved), labels, internal notes, attachment metadata, failed-message retry, and 8s polling refresh (DB-backed realtime compatible path; no Socket.IO required).

## Campaigns

WhatsApp campaigns queue audience rows, enforce consent and opt-outs, rate-limit, dedupe phone+campaign, and process via `processWhatsAppCampaignQueue`. Status `demo_simulated` is explicit and separate from `sent`.
