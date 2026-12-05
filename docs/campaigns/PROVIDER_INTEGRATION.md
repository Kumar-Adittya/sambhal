# Provider integration

The campaign route calls `dispatchQueuedCampaign`. That function calls `sendSmsMessage` or `sendEmailMessage`. It does not import vendor URLs.

## Mode

`COMMUNICATIONS_PROVIDER_MODE=mock` always uses the mock adapter, including in `npm run test:communications`.

When the mode is unset:

- SMS is mock until `MSG91_AUTH_KEY` and `MSG91_SENDER_ID` are both set.
- Email is mock until `SES_FROM_EMAIL` is set.

Mock responses use `simulated: true`, `status: "accepted"`, and an id prefixed with `mock_`. They are not deliveries.

## MSG91

Live mode posts to `https://control.msg91.com/api/v5/flow/` with the auth key in the header. `MSG91_TEMPLATE_ID` is required. The approved DLT template must accept the rendered text as `var1`. The client does not send free-form promotional SMS outside that template.

A non-2xx response is a failure. HTTP 429 is treated as permanent for this version and the reservation is released. There is no automatic retry loop. A timeout or network error is `reconcile`: the reservation stays, and the recipient is not sent again.

Development status: verified. Live provider status: blocked.

## Amazon SES

Live mode, which is any non-mock run with `SES_FROM_EMAIL` set, returns `ses_live_not_enabled`. The SES SDK is not a dependency, and domain identity, SPF, DKIM, and DMARC are not configured here.

The SES webhook route can record delivery, bounce, complaint, open, and click events once a secret-authenticated payload arrives. That does not mean SES is emitting those events.

Development status: verified. Live provider status: blocked.

## Meta WhatsApp

Dealer sends stay in `src/lib/whatsapp/cloud-api.ts` and `campaign-send.ts`. Each account has its own `wa_credentials` row. The new dispatcher does not send WhatsApp and does not fall back to a shared number.

`verifyMetaWebhookSignature` checks `X-Hub-Signature-256`. Embedded Signup, WABA selection, and phone-number onboarding are not implemented. Tokens that already exist continue to use `encryptPortalCredentials`.

Development status: existing adapter, signature helper tested. Live provider status: blocked.

## Health

`GET /api/communications/status` returns `verification.sms.live`, `verification.email.live`, and `verification.whatsapp.live`. `blocked` means no live provider call has been verified.
