# Billing integration (Razorpay)

## Credentials (server-only)

| Variable | Purpose |
|---|---|
| `RAZORPAY_KEY_ID` | Publishable key (`rzp_test_…` for test mode) |
| `RAZORPAY_KEY_SECRET` | API secret for orders + payment signature |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook HMAC secret |
| `RAZORPAY_DEMO_SIGNING_SECRET` | Optional override for demo signatures |
| `PORTAL_CREDENTIALS_KEY` | Fallback demo signing / encryption key |

When keys are absent, Sambhal runs **demo billing**: orders are synthetic (`order_demo_*`) and activation still requires `POST /api/billing/verify` with the checkout `verification_token` and a server-minted signature.

## Trust rules

- Never activate from `/billing/success` query params alone.
- Checkout issues a one-time `verification_token` stored on `payments`.
- `verifyAndActivatePayment` checks Razorpay `order_id|payment_id` HMAC.
- Webhooks at `POST /api/billing/webhook` verify `X-Razorpay-Signature` when secret is set.
- Provider event ids are unique → duplicate webhooks are no-ops.
- Payment rows support idempotency keys; captured payments are not double-applied.

## APIs

- `POST /api/billing/checkout` — create order + pending subscription
- `POST /api/billing/verify` — activate after signature (or `demo_complete`)
- `POST /api/billing/webhook` — Razorpay events
- `GET/POST /api/billing` — dealer billing dashboard actions
- `GET /api/billing/invoices/[id]` — download invoice HTML
- `GET/POST /api/admin/billing` — super admin console

## Invoices

Paid activations create `invoices` with HTML download. Refund status fields exist on `payments` for gateway updates.
