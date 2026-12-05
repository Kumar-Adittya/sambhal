# Live provider proof procedures

**Purpose:** authorized, single-recipient (or tiny allowlisted) proofs on staging.  
**Do not** send promotional blasts. **Do not** mark Live Provider Verified from mocks or load harnesses.  
**Do not** deploy to production from these procedures.

Prerequisites: migration 022 applied; staging secrets loaded; `npm run verify:communications-staging`; allowlists set; test wallet funded; checklists in [`STAGING_VERIFICATION.md`](./STAGING_VERIFICATION.md).

---

## Common evidence template (safe)

Record in the staging execution report (no secrets / no full phones):

| Field | Example |
|---|---|
| UTC timestamp | 2026-12-05T12:00:00Z |
| Channel | ses / msg91 / meta / razorpay |
| Campaign or order id | uuid prefix |
| Provider message / payment id prefix | first 8 chars |
| Wallet balance before / after (paise) | 500000 → 499976 |
| Webhook event status | delivered / paid |
| Billing reconciliation | `billing_state=settled` + ledger rows |
| Result | PASS / FAIL / BLOCKED |
| Operator | name |

---

## A. Amazon SES (email)

1. Confirm identity verified, SPF/DKIM/DMARC, region, and `SES_FROM_EMAIL`.
2. Register event destination → staging `/api/webhooks/ses` with `SES_WEBHOOK_SECRET`.
3. Allowlist one internal inbox via `COMM_STAGING_ALLOWLIST_EMAILS`.
4. Launch **one** transactional/test campaign (not promotional blast).
5. Confirm provider accept → MessageId stored; `simulated=false`; wallet reserved then settled.
6. Confirm delivery (or bounce) webhook applied once; duplicate event_id is ignored.
7. Confirm bounce/complaint updates suppression when tested.
8. Sign **Live Provider Verified** only after steps 5–7 pass.

---

## B. MSG91 (SMS)

1. Confirm DLT PE ID, approved sender, and approved **test/transactional** template id.
2. Point DLR callback at staging `/api/webhooks/msg91` with shared secret.
3. Allowlist one internal MSISDN; `COMM_STAGING_MAX_BATCH=1`.
4. Send one template message only.
5. Confirm live API accept id; wallet settle on accept; release on hard fail.
6. Confirm DLR 200 with secret; unauthorized 401; duplicate event no double-process.
7. Sign **Live Provider Verified** only after delivery + billing reconcile.

---

## C. Meta WhatsApp

1. Staging Meta app + WABA; Embedded Signup or manual `wa_credentials`.
2. `account_wa.mode=live`, `connection_status=connected`.
3. Approved **test** template; allowlisted recipient.
4. Enforce signatures (`WHATSAPP_APP_SECRET` / `WHATSAPP_REQUIRE_SIGNATURE=1`).
5. One template send; store wamid; reconcile delivery webhook.
6. Confirm unsigned / bad HMAC → 401.
7. Sign **Live Provider Verified** only after delivery + billing reconcile.

---

## D. Razorpay wallet top-up (test keys first)

1. Use `rzp_test_` keys only on staging until test PASS.
2. Create order via `/api/communications/wallet/topup`.
3. Complete Checkout test payment.
4. Confirm single credit; failed payment no credit; invalid signature rejected; duplicate verify/webhook no double-credit.
5. Repeat with live keys only after finance sign-off — that is Live Provider Verified for wallet.

---

## Explicit blockers

If any of AWS identity, MSG91 DLT template, Meta App Review / WABA, or Razorpay keys are missing, mark the channel **BLOCKED** and leave Live Provider Verified unchecked.
