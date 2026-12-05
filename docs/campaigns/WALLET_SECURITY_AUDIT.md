# Communications wallet security & regression audit

Date: 2026-12-05  
Scope: Admin-managed communication credits + Razorpay wallet top-up deferral  
Mode: **Read-only audit** (tests added only for security gaps; no production deploy; no staging/live provider claims)

Overall: **PASS** (code + local regression) · Staging/live: **BLOCKED** (no host/credentials in this session)

---

## 1. Endpoint-by-endpoint authorization

| Endpoint | Auth gate | Dealer access | Result |
|---|---|---|---|
| `GET /api/admin/communications/wallet` | `getApiSuperAdminContext()` → 401/403 if not `super_admin` | Denied | **PASS** |
| `GET …?account_slug=&format=csv` | Same super-admin gate before CSV | Denied | **PASS** |
| `POST /api/admin/communications/wallet` | Super admin + `confirm` required + explicit `account_slug` | Denied | **PASS** |
| `GET /api/communications/wallet` | `getApiDealerContext()`; queries **only** `ctx.account.id` | Own tenant only | **PASS** |
| `POST /api/communications/wallet` | Always 403 | Cannot adjust | **PASS** |
| `POST /api/communications/wallet/topup` | Dealer session, then top-up flag; default 403 disabled | Cannot create/verify orders when deferred | **PASS** |
| `/admin/communications-wallet` page | `requireSuperAdmin()` via admin layout | Redirect/forbidden | **PASS** |

`getApiSuperAdminContext` requires authenticated dealer context **and** `role === "super_admin"` (`src/lib/session.ts`).

---

## 2. Tenant isolation

| Check | Result | Evidence |
|---|---|---|
| Dealer read uses session account id only (no client-supplied account_id) | **PASS** | `wallet/route.ts` GET |
| Cross-tenant ledger leak | **PASS** | Test: `isolates wallet summaries and ledgers by account_id` |
| Admin adjust requires explicit slug resolution | **PASS** | POST body `account_slug` → DB lookup |
| Campaign spend in summary scoped by account | **PASS** | `getWalletSummary(accountId)` SQL |

No wallet API accepts a free-form foreign `account_id` from dealers.

---

## 3. Wallet integrity

| Check | Result | Evidence |
|---|---|---|
| DB transaction + `FOR UPDATE` on wallet row | **PASS** | `applyBalance` in `wallet.ts` |
| Idempotency (duplicate key → no second debit/credit) | **PASS** | Tests: duplicate adjust; immutability probe |
| Insufficient funds rejected (no negative balance) | **PASS** | Overdraft test + `next < 0` guard |
| Audit: actor, reason, reference, previous/resulting balance, timestamp | **PASS** | `privacy_audit_logs` detail JSON + `created_at`; test `writes audit detail…` |
| Ledger not silently edited/deleted via app APIs | **PASS** | No UPDATE/DELETE routes on `wallet_transactions`; duplicate idempotency cannot rewrite amount |
| Campaign reserve/release independent of admin credits | **PASS** | Existing dispatch/WA paths + communications suite |

Concurrency note: Postgres row lock is present. Local PGlite does not safely parallelize writers; sequential unique-key integrity is tested. Treat true multi-connection concurrency as **PASS (code)** / rely on Postgres in staging.

---

## 4. Razorpay isolation

### Code search (application TS/TSX/JS; excluding docs noise)

| Surface | Role when top-up deferred |
|---|---|
| `src/lib/billing/razorpay.ts`, `/api/billing/*`, SaaS webhooks | **Preserved** for subscriptions |
| `wallet-topup.ts` / topup route / `WalletTopupForm` | Isolated; gated by `COMMUNICATIONS_WALLET_TOPUP_ENABLED` (default off) |
| `communication_wallet_payments` | Table retained; no new credits when disabled |
| `creditWalletFromRazorpayWebhook` | Returns `disabled: true` **before** any `adjustWallet` | 
| `validateCommunicationsEnvironment` | Razorpay keys **not** required unless top-up enabled |

| Check | Result |
|---|---|
| Disabled top-up does not block startup/env validation | **PASS** (flag off → no Razorpay comms blockers) |
| Disabled top-up does not block dispatch | **PASS** (dispatch never calls top-up) |
| Webhook cannot credit communications wallet when disabled | **PASS** (unit test) |
| Subscription billing regression | **PASS** (`npm run test:billing` 23/23) |

---

## 5. Regression results (this audit)

| Command | Result |
|---|---|
| `npm run test:communications` | **30/30 PASS** |
| `npm run test:billing` | **23/23 PASS** |
| `npx tsc --noEmit` | **PASS** (exit 0) |
| Production build | **PASS** compile + TS + 88 static pages; `.next/BUILD_ID` written. Post-finalize `kill EACCES` is an environment teardown quirk, not a compile failure. |

**Not claimed:** Staging Verified, Live Provider Verified, Internal Pilot Verified (no staging host or provider credentials in this session).

---

## 6. Remaining security issues

| Severity | Issue | Notes |
|---|---|---|
| **Low** | Client/server top-up flag split (`NEXT_PUBLIC_…` vs server env) | UI may hide Checkout while server still rejects (safe) or show form if public flag wrongly set while server off (API still 403). Prefer keeping both off. |
| **Low** | Default admin idempotency key derives from slug/amount/reason/ref | Intentional dedupe; operators should supply unique `idempotency_key` for intentional repeats of the same adjustment shape. |
| **Low** | True multi-connection concurrency not exercised under PGlite | Mitigated by `FOR UPDATE` on Postgres; verify once on staging DB. |
| **Info** | Razorpay SaaS keys may still be present for subscriptions | Expected; communications launch does not depend on wallet top-up keys. |

**Critical / High:** none identified in this audit.

---

## 7. Final summary

| Area | Status |
|---|---|
| Authorization (admin + dealer) | **PASS** |
| Tenant isolation | **PASS** |
| Wallet concurrency / idempotency / audit | **PASS** |
| Razorpay deferral isolation | **PASS** |
| Subscription billing regression | **PASS** |
| Tests + typecheck + build | **PASS** |
| Staging / live-provider verification | **BLOCKED** (infra/credentials absent) |

**Verdict: PASS** for code-level wallet security and regression.  
**BLOCKED** for any claim of staging or live provider verification.
