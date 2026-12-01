# SaaS subscriptions

Sambhal Phase 7 turns the dealer OS into a subscription SaaS.

## Public funnel

| Route | Purpose |
|---|---|
| `/pricing` | Live plan catalog from `subscription_plans` |
| `/register` | Create agency + dealer_admin user |
| `/onboarding` | 11-step wizard → plan → checkout |
| `/billing/checkout-demo` | Test/demo payment UI (signed verify) |
| `/billing/success` | Post-verify confirmation |
| `/billing/failed` | Failed payment |
| `/terms` / `/privacy` | Legal |

Existing `/login` and marketing `/` remain.

## Plans

Catalog codes: `starter`, `growth`, `business`, `enterprise`.

Prices and feature values live in `subscription_plans` + `plan_features` and are editable in `/admin/billing`. UI never hardcodes prices.

Demo accounts receive an active **Growth** subscription automatically so existing portal modules keep working.

## Account lifecycle

1. Register → `accounts.status=onboarding`, unique `account_id` + slug
2. Onboarding profile / WhatsApp / microsite slug
3. Checkout creates `subscriptions` (pending) + `payments` (pending)
4. Server verifies Razorpay (or demo HMAC) → `active`
5. Portal `/portal/billing` for usage, invoices, upgrade/downgrade/cancel

Duplicate email registration is rejected. Demo dealers are never deleted or overwritten.
