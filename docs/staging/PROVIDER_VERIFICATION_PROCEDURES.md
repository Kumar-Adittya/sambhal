# Provider staging verification procedures

**Rule:** Mock Graph / mock MSG91 / mock SES / mock Exotel / mock Razorpay ≠ provider verification.  
Statuses: `CODE_VERIFIED` → `STAGING_CONFIGURED` → `PROVIDER_SANDBOX_VERIFIED` / `STAGING_VERIFIED` → `LIVE_PROVIDER_VERIFIED` (only with evidence).

All live steps require **separate explicit authorization** and staging credentials.

## Meta WhatsApp Cloud API

### Code-ready checklist (local)

- [ ] Embedded Signup routes + platform Meta admin UI
- [ ] Tenant authorization / connection gate
- [ ] WABA + phone discovery paths
- [ ] Phone registration prerequisites documented
- [ ] System-user / token storage encrypted; expiry + reauth flags
- [ ] Webhook GET verify challenge (platform then tenant)
- [ ] Webhook POST signature multi-tenant fail-closed
- [ ] Inbound routing by `phone_number_id` / WABA
- [ ] Outbound gateway routing + suspend/disconnect
- [ ] Template sync + approval status honesty
- [ ] Delivery status monotonic updates
- [ ] Duplicate event ledger (`wa_webhook_events`)
- [ ] Retry / DLQ visibility
- [ ] Multi-connection tables 032–034

### Staging (authorized)

1. Set `APP_ORIGIN`, `WHATSAPP_APP_SECRET`, verify token, `WHATSAPP_REQUIRE_SIGNATURE=1`.
2. Point Meta callback to `https://<host>/api/webhooks/whatsapp`.
3. Complete verify challenge; record challenge response timestamp.
4. Connect test WABA / test number via ES or Advanced credentials.
5. Sync templates; confirm approved names only.
6. Send **authorized test** inbound + outbound (test numbers only).
7. Confirm inbox message, delivery status, no cross-tenant leakage.
8. File evidence under `docs/staging/evidence/` using the template.

**Do not** claim Business Verification / App Review / Tech Provider without ops-asserted evidence rows.

## MSG91

1. Auth key works against staging API.
2. Sender ID + DLT template mapped.
3. Allowlisted MSISDN only (`COMM_STAGING_ALLOWLIST_PHONES`).
4. Send test → delivery receipt webhook with `MSG91_WEBHOOK_SECRET`.
5. Failure path (invalid template) recorded.

## AWS SES

1. From identity verified; production access status recorded.
2. Send to allowlisted email.
3. Bounce/complaint SNS → `/api/webhooks/ses` with shared secret.
4. Suppression behavior documented.

## Exotel

1. Sandbox credentials; caller ID configured.
2. `VOICE_LIVE_AUTHORIZED=false` unless PSTN explicitly authorized.
3. Call initiation + status webhook signature.
4. DND / consent checks exercised.

## Razorpay

1. `RAZORPAY_MODE=test`.
2. Order create + payment signature verify.
3. Webhook duplicate protection + wallet credit idempotency.
4. Refund flow in test mode.
5. Keep `COMMUNICATIONS_WALLET_TOPUP_ENABLED=0` unless authorized.

## Evidence template

See [`CERTIFICATION_EVIDENCE_TEMPLATE.md`](./CERTIFICATION_EVIDENCE_TEMPLATE.md).
