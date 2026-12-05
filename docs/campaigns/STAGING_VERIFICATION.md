# Staging verification guide

Purpose: controlled staging checks for SMS, Email, WhatsApp, wallet top-up, and pricing.  
**No unrestricted promotional campaigns. No production deploy from this guide.**

Execution evidence: [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md).  
**Final staging attempt STOPPED** — missing host/credentials: [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md).  
Live proof steps: [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md).  
Migration recovery: [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md).

Code baseline already verified in development / staging execution (local):

| Check | Result |
|---|---|
| `npm run test:communications` | 21/21 pass |
| `npm run test:communications-load:10k` | 10,000 simulated; wallet debit 0 |
| `npm run verify:communications-staging` | PASS helpers (secrets still required on host) |
| TypeScript | clean (prior baseline) |
| Live provider proof | **BLOCKED** until human-authorized staging runs below |

---

## Staging environment rules

1. Use a dedicated staging host / project (not production).
2. Store secrets in the host secret store (Vercel/AWS/Doppler/etc.). **Never commit secrets.**
3. Set `COMMUNICATIONS_PROVIDER_MODE=live` only after env validation passes.
4. Restrict recipients to an allowlist of internal test mobiles/emails.
5. Keep dispatch quotas low (`COMM_STAGING_MAX_BATCH`, admin-only launch).
6. Activate only **verified** pricing rows for staging.
7. Fund a **test wallet** with a known amount; record balance before/after every proof.
8. Register staging webhook URLs and verify signatures/secrets before any send.

Template: [`.env.staging.example`](../../.env.staging.example)  
Preflight: `npm run verify:communications-staging`

---

## Preflight (every staging session)

- [ ] Migration `022_communications_production_hardening.sql` applied
- [ ] `npm run verify:communications-staging` reports `ok: true` (or documents intentional channel disable)
- [ ] Instrumentation starts without throwing
- [ ] Seed/draft prices are **not** active unless explicitly verified
- [ ] At least one staging dealer account with test wallet credited
- [ ] Recipient allowlist documented (names + purpose only; no secrets)

---

## SES verification checklist

Do **not** mark Live Provider Verified until an authorized test email is delivered and events reconcile.

| Step | Owner | Status | Evidence (no secrets) |
|---|---|---|---|
| AWS account access for staging | | | Account ID / alias only |
| SES region matches `AWS_REGION` | | | e.g. `ap-south-1` |
| Sending identity verified (email or domain) | | | Identity ARN/name |
| SPF published | | | Hosted zone note |
| DKIM enabled / verified | | | |
| DMARC policy set (at least `p=none` for staging) | | | |
| Account out of SES sandbox **or** recipients verified | | | |
| `SES_FROM_EMAIL` matches verified identity | | | |
| `SES_WEBHOOK_SECRET` strong (≥16, non-placeholder) | | | Present / absent only |
| SNS/topic or event destination → `/api/webhooks/ses` | | | URL only |
| Authorized test send accepted (MessageId stored) | | | MessageId prefix |
| Delivery notification received | | | Event id hash/prefix |
| Bounce test (if allowed) updates suppression | | | |
| Complaint test updates suppression | | | |
| Wallet: live accept settled; mock never used | | | Ledger row ids |

Gate: **Development Verified** (code) → **Staging Verified** (this table) → **Live Provider Verified** (signed evidence) → **Production Approved**.

---

## MSG91 verification checklist

Use transactional / approved test templates only. **Do not send promotional blasts during verification.**

| Step | Owner | Status | Evidence |
|---|---|---|---|
| MSG91 staging/test account | | | |
| `MSG91_AUTH_KEY` present (not logged) | | | |
| Sender header approved | | | Sender ID |
| DLT Principal Entity ID on file | | | PE ID |
| Approved template / flow ID = `MSG91_TEMPLATE_ID` | | | Template id |
| Template category appropriate for test | | | |
| Destination = internal test MSISDN only | | | Last 4 digits |
| Live API accept returns provider request id | | | Id prefix |
| DLR callback hits `/api/webhooks/msg91` with secret | | | HTTP 200 |
| Unauthorized callback rejected (401) | | | |
| Duplicate event_id does not double-process | | | |
| Wallet reservation settled only on real accept | | | |
| Failed send releases reservation | | | |

---

## WhatsApp verification checklist

| Step | Owner | Status | Evidence |
|---|---|---|---|
| Meta Developer App (staging) | | | App id |
| Business verification | | | |
| Tech Provider / Embedded Signup eligibility | | | |
| App Review permissions granted (or test mode documented) | | | |
| `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` set | | | Config id |
| `META_APP_ID` / `META_APP_SECRET` set | | | Present only |
| Dealer completes Embedded Signup on staging | | | Account slug |
| WABA + phone_number_id stored in `wa_credentials` | | | Phone id suffix |
| `account_wa.mode=live` and `connection_status=connected` | | | |
| Approved **test** template available | | | Template name |
| Live test delivery to internal number | | | wamid prefix |
| `WHATSAPP_APP_SECRET` enforced (unsigned → 401) | | | |
| Invalid `X-Hub-Signature-256` → 401 | | | Run `verify:communications-staging` signature case |
| Delivery / read webhooks applied | | | Event statuses |
| Campaign launch blocked when WABA disconnected | | | |

---

## Razorpay verification checklist (test keys first)

| Step | Owner | Status | Evidence |
|---|---|---|---|
| `RAZORPAY_KEY_ID` test key | | | `rzp_test_…` prefix ok |
| `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` set | | | |
| Create top-up order via `/api/communications/wallet/topup` | | | order id |
| Checkout opens (test mode) | | | |
| Successful payment credits wallet once | | | balance delta |
| Failed payment does not credit | | | |
| Invalid signature rejected | | | |
| Duplicate webhook / verify does not double-credit | | | idempotency key |
| Ledger `wallet_transactions` immutable + consistent | | | |
| Repeat with live keys only after test PASS | | | |

---

## Pricing verification

Use [`PRICING_VERIFICATION_SHEET.md`](./PRICING_VERIFICATION_SHEET.md).

1. Enter vendor invoice/quote values.  
2. Insert as `draft` / `verified` via admin pricing API.  
3. Promote to `active` only after dual review.  
4. Confirm live `getActivePrice` returns the active row (draft seed must not win in live mode).

---

## Staging dispatch controls

Recommended env (staging host only):

```bash
COMMUNICATIONS_PROVIDER_MODE=live
COMMUNICATIONS_ENABLED_CHANNELS=   # empty until a channel is Live Provider Verified; then add only that channel
COMM_STAGING_MAX_BATCH=1
COMM_STAGING_ALLOWLIST_EMAILS=qa@yourcompany.com
COMM_STAGING_ALLOWLIST_PHONES=9198XXXXXXXX
WHATSAPP_REQUIRE_SIGNATURE=1
```

Operational rules:

- Only super_admin / designated staging dealers may launch.
- One recipient per proof send unless explicitly expanded.
- Pause campaigns after proof; drain queue before changing secrets.

---

## Evidence capture (safe)

Record for each proof:

- UTC timestamp  
- Channel + campaign id  
- Provider message id **prefix** (not full tokens)  
- Wallet balance before/after  
- Webhook event status  
- Pass/Fail  

Do not paste access tokens, auth keys, or full phone numbers into git.
