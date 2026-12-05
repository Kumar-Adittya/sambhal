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

## Admin-managed communication credits (current launch model)

Self-serve Razorpay wallet top-up is **deferred**. Dealers cannot recharge the communication wallet themselves.

- Super admins allocate credits from `/admin/communications-wallet` or `POST /api/admin/communications/wallet`.
- Every adjustment creates an immutable `wallet_transactions` row inside a DB transaction (`FOR UPDATE` on the wallet).
- Idempotency keys prevent duplicate submissions.
- Actor user id, reason, optional reference id, previous balance, and resulting balance are audited (`privacy_audit_logs`).
- Negative balances are rejected.
- Dealers cannot `POST` balance changes (`GET /api/communications/wallet` is read-only; dealer `POST` → 403).
- **Admin credits are not payment receipts and do not create GST invoices.** They are operational communication credits, distinct from cash received via Razorpay subscription checkout.

### Reactivating Razorpay wallet top-up later

Keep `src/lib/communications/wallet-topup.ts`, `/api/communications/wallet/topup`, and `WalletTopupForm` in place. Set:

```bash
COMMUNICATIONS_WALLET_TOPUP_ENABLED=1
NEXT_PUBLIC_COMMUNICATIONS_WALLET_TOPUP_ENABLED=1
```

Historical `communication_wallet_payments` rows are preserved. SaaS subscription Razorpay checkout is unaffected and continues to use `/api/billing/*`.

## Reporting money

`marketing_campaigns.actual_cost_paise` is the net of reserve and release rows for that campaign. It is not a second deduction.
