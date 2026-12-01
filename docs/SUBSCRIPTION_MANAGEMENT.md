# Subscription management (Phase 9)

## Dealer flow

1. Open **Billing** (`/portal/billing`).
2. Compare Starter / Growth / Business / Enterprise pricing, features, and limits.
3. Submit a **manual subscription request** (upgrade, downgrade, renew, or new).
4. Optionally attach payment method hint + reference (UTR, bank ref, etc.).
5. Track request history: Pending → Under Review → Approved / Rejected / Cancelled.

**Important:** submitting a request never activates plan features. Only Super Admin approval updates the subscription and entitlements.

## Request statuses

| Status | Meaning |
|---|---|
| `pending` | Submitted by dealer |
| `under_review` | Super Admin reviewing |
| `approved` | Subscription activated for the requested plan |
| `rejected` | Declined with remarks |
| `cancelled` | Cancelled by dealer (while open) |

One open request (`pending` / `under_review`) is allowed per account.

## Super Admin flow

Path: `/admin/subscriptions`

- Search by dealer, tenant slug, plan, status.
- Mark under review, approve, or reject with internal remarks.
- Set start / expiry dates on approval.
- Record manual payments: amount, method (UPI / Bank Transfer / Cash / Other), transaction ID, payment date, verification status, verified by, remarks.
- Lifecycle actions: extend, upgrade, downgrade, suspend, deactivate, reactivate (`/api/admin/subscription-requests` action `lifecycle`).

## Subscription lifecycle (effective)

| Lifecycle | How determined | Access |
|---|---|---|
| `pending_approval` | Open request, no usable sub | Existing data OK; gated creates limited by current plan/fallback |
| `trialing` / `active` | Subscription status | Full plan + overrides |
| `expiring_soon` | Active with period end ≤ 14 days | Full access; warn dealer |
| `expired` | Period ended / status expired | Data preserved; gated mutations blocked |
| `suspended` | Admin suspend | Data preserved; gated mutations blocked |
| `cancelled` | Cancelled | Data preserved; gated mutations blocked |

## APIs

| Endpoint | Role | Purpose |
|---|---|---|
| `GET/POST /api/billing/requests` | Dealer | List/create/cancel own requests |
| `GET/POST /api/admin/subscription-requests` | Super Admin | Queue, approve/reject, payments, lifecycle |
| `GET/POST /api/billing` | Dealer | Existing Phase 7 checkout (unchanged) |

## Payments

Manual payment records live in `manual_payment_records`. Verification is always a deliberate Super Admin action — the system never invents “verified” without an admin call.

## Audit

`subscription_audit_logs` stores account_id, actor_user_id, action, entity, previous_value, new_value, reason, timestamp. Dealers cannot modify these rows.
