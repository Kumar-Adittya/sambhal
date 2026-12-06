# WhatsApp Business Cloud API integration

## Overview

Sambhal uses the **official Meta WhatsApp Business Cloud API** only. Demo mode simulates outbound messages locally with delivery status `demo_simulated` and **never** marks messages as delivered or read without Meta confirmation.

## Architecture (platform app + per-dealer tokens)

| Secret | Owner | Where |
|--------|-------|-------|
| `WHATSAPP_APP_SECRET` | Platform Meta app | Env — verifies `X-Hub-Signature-256` on webhook POST |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Platform Meta app | Env — webhook GET challenge (preferred) |
| Access token | Dealer WABA | `wa_credentials.access_token_encrypted` (AES-GCM `v1:`) |
| Phone Number ID / WABA ID | Dealer | `account_wa` / `wa_credentials` (plaintext ids) |
| `PORTAL_CREDENTIALS_KEY` | Platform | Env — encrypts dealer tokens |

One Meta app callback URL serves all tenants. Route inbound traffic by `metadata.phone_number_id`, then fallback `entry.id` → `waba_id`.

## Required env

- `PORTAL_CREDENTIALS_KEY`
- `WHATSAPP_APP_SECRET`
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (or `WHATSAPP_VERIFY_TOKEN`)
- `WHATSAPP_REQUIRE_SIGNATURE=1` (production)
- `WHATSAPP_GRAPH_VERSION` (default `v21.0`)
- Embedded Signup (optional until App Review): `META_APP_ID`, `META_APP_SECRET`, `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID`

## Onboarding

1. Open `/portal/whatsapp`.
2. Enter Phone Number ID, WABA ID, access token. Leave verify token blank to apply the platform token on save.
3. Save — secrets are encrypted; the UI only shows a token hint. Live saves auto-run a connection test.
4. **Test connection** — Connected requires a successful Graph GET on the phone number ID.
5. **Sync templates** — pulls Meta message templates into `wa_message_templates`.
6. Or use **Connect with Meta** (Embedded Signup) when env config is present.
7. Meta Developer Console webhook:
   - Callback URL: `https://<host>/api/webhooks/whatsapp`
   - Verify token: platform `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
   - Fields: `messages` (includes statuses)

## Sending rules

1. Check `wa_opt_outs`.
2. Check lead WhatsApp consent when a lead is linked.
3. Demo / incomplete credentials → `demo_simulated`.
4. Live + connected:
   - Inside 24h customer care window → text / media Graph send.
   - Outside window → **only** Graph `type: "template"` via `sendWhatsAppTemplate` (never free-form text).
5. Delivery statuses from Meta (`sent`, `delivered`, `read`, `failed`) update inbox rows monotonically.

## Templates

- Sync: `POST /api/whatsapp/templates/sync`
- Catalog: `wa_message_templates` (name, language, status, components, meta_template_id)
- Inbox Templates modal lists approved/demo WA templates plus local quick replies

## Webhook

- `GET /api/webhooks/whatsapp` — platform token first, then per-tenant compat
- `POST /api/webhooks/whatsapp` — signature via platform app secret; inbound + status; idempotent on `provider_message_id`

## Inbox

`/portal/inbox` — filters, takeover, notes, attachments, brochures/quotes, templates, 8s polling. See `docs/whatsapp/META_LIVE_GAP_REPORT.md` and staging verification doc.

## Staging proof

Live Meta send/receive evidence: `docs/whatsapp/META_LIVE_STAGING_VERIFICATION.md` (currently **BLOCKED** until credentials + evidence).
