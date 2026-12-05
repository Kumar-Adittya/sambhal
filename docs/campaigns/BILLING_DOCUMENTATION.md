# Billing

Subscriptions and the communication wallet are separate.

- The existing plan price pays for platform features. Plan rows stay in `subscription_plans`.
- The wallet pays for accepted messages.
- A message estimate is `provider paise + markup paise + tax`. Tax is `tax_bps` on the sum of provider and markup. 1800 basis points is 18 percent.
- SMS units are segments. GSM-7 uses 160 characters for one segment and 153 for each later segment. UCS-2 uses 70 and 67. Extension characters such as `€` count as two GSM septets.
- The estimate uses the template length. Dispatch charges the rendered body, so a long name can change the SMS segment count.

## Reservation

1. Insert `campaign_messages` with idempotency key `{campaignId}:{audienceId}`.
2. Reserve the quoted paise with key `reserve:{campaignId}:{audienceId}`.
3. Call the provider.
4. On permanent failure, release the same amount with key `release:{campaignId}:{audienceId}`.
5. On acceptance, insert `communication_usage` and set the audience to `sent` or `demo_simulated`.
6. On timeout, set `reconcile` and do not release or retry.

A zero balance leaves the recipient `queued` and stops the batch. Nothing is marked delivered.

## Admin adjustments

Super admins adjust a wallet from `/admin/billing` or `POST /api/admin/communications/wallet`. The reason is stored on the ledger and in `privacy_audit_logs`. Dealers cannot credit themselves.

Razorpay is not wired to wallet top-ups. Subscription checkout is unchanged.

## Reporting money

`marketing_campaigns.actual_cost_paise` is the net of reserve and release rows for that campaign. It is not a second deduction.
