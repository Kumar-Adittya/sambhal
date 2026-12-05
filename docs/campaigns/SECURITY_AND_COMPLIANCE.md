# Security and compliance

## Consent

SMS sends require `leads.sms_consent` or `communication_preferences.sms_opt_in` for that mobile. Email sends require `leads.email_consent` or `communication_preferences.email_opt_in`. A general `leads.consent` flag does not authorize SMS or email.

`recordConsent` now accepts channel `sms` and updates `sms_opt_in` plus `leads.sms_consent` when a lead id is present. Email consent updates `email_consent`.

Promotional WhatsApp campaigns require explicit `whatsapp_consent` or `communication_preferences.whatsapp_opt_in`. General `leads.consent` is not enough for blasts. One-to-one welcome helpers in `automations/welcome.ts` still have their own eligibility rules and are not the promotional campaign path.

Audience preview applies the same SMS and email rule and always excludes `suppression_list`. Consent is AND-ed outside the filter group, so an OR filter cannot bypass it.

Opt-out keywords on inbound WhatsApp remain in the existing webhook. Email bounce and complaint webhooks add the address to `suppression_list`.

## DLT

Live MSG91 sends require `MSG91_TEMPLATE_ID`. The adapter will not post free-form SMS to MSG91 when that id is missing.

## Webhooks

MSG91, SES, and the dispatch cron fail closed without their secrets. Comparison uses `timingSafeEqual`.

WhatsApp signature verification runs when `WHATSAPP_APP_SECRET` is set. Until that variable is set, unsigned WhatsApp posts are still accepted. Set `WHATSAPP_REQUIRE_SIGNATURE=1` to reject them.

## Tenant and money controls

- Dealer APIs do not trust a client `account_id`.
- Wallet updates are transactional and cannot cross zero.
- Ledger idempotency keys stop a retried reservation from deducting twice.
- Provider event ids stop a retried webhook from counting twice.
- Admin pricing and wallet routes require `super_admin`.

## Not completed

- Postgres row-level security.
- Field-level encryption beyond the existing portal credential helper. New provider secrets are env vars, not database columns.
- A retention job for the new message tables. Existing privacy retention policies are unchanged.
- A legal review of DPDP, TRAI DLT, and Meta commerce policy. Do not treat this module as that review.
