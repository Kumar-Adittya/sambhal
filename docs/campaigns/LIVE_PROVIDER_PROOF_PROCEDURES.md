# Live provider proof procedures

**Purpose:** authorized, **single-recipient** proofs on staging.  
**Do not** send promotional blasts or message real customers.  
**Do not** mark Live Provider Verified from mocks or load harnesses.  
**Do not** deploy to production from these procedures.  
**Razorpay wallet top-up is deferred** — use admin credits for wallet funding.

Prerequisites: migration 022; staging secrets; `npm run verify:communications-staging`; allowlists; admin-funded test wallet; [`PROVIDER_READINESS_MATRIX.md`](./PROVIDER_READINESS_MATRIX.md).

Keep `COMMUNICATIONS_ENABLED_CHANNELS` empty or `none` until the channel under test is ready, then set **only that channel**.

---

## Operator approval gate (mandatory)

Before **each** live send, record:

| Field | Value |
|---|---|
| Operator name | |
| UTC approval timestamp | |
| Channel | email / sms / whatsapp |
| Allowlisted recipient (last 4 / domain only) | |
| Purpose | staging proof — not customer marketing |
| Approval | **I authorize one test message** |

Without written approval, leave status **BLOCKED**.

---

## Common evidence template (safe)

| Field | Example |
|---|---|
| UTC timestamp | 2026-12-05T12:00:00Z |
| Channel | ses / msg91 / meta |
| Campaign id | uuid prefix |
| Provider message id prefix | first 8 chars |
| Wallet balance before / after (paise) | 500000 → 499976 |
| Webhook event status | delivered |
| Billing reconciliation | `billing_state=settled` + ledger |
| Result | PASS / FAIL / BLOCKED |
| Operator | name |

---

## 1. One email recipient (SES)

1. Operator approval signed.  
2. Identity verified; SPF/DKIM/DMARC; region; `SES_FROM_EMAIL`.  
3. Event destination → `/api/webhooks/ses` + `SES_WEBHOOK_SECRET`.  
4. `COMM_STAGING_ALLOWLIST_EMAILS` = that inbox only; `COMM_STAGING_MAX_BATCH=1`.  
5. Activate email pricing; set `COMMUNICATIONS_ENABLED_CHANNELS=email`.  
6. Send **one** transactional/test campaign.  
7. Record accept MessageId prefix; `simulated=false`; wallet reserve→settle.  
8. Confirm delivery/bounce webhook once; duplicate ignored.  
9. Set channels back to `none` unless continuing internal pilot.  
10. Sign Live Provider Verified only after 7–8 pass.

---

## 2. One SMS recipient (MSG91)

1. Operator approval signed.  
2. DLT PE + approved sender + **test/transactional** template id.  
3. DLR → `/api/webhooks/msg91` + secret.  
4. Allowlist one MSISDN; batch=1; `COMMUNICATIONS_ENABLED_CHANNELS=sms`.  
5. Send **one** template message.  
6. Record provider request id; wallet settle/release; DLR 200; unauthorized 401; duplicate ignored.  
7. Disable channel (`none`) after proof unless pilot continues.  
8. Sign Live Provider Verified only after delivery + billing reconcile.

---

## 3. One WhatsApp recipient (Meta)

1. Operator approval signed.  
2. Staging Meta app + WABA; HMAC enforced.  
3. Approved **test** template; allowlisted recipient; batch=1.  
4. `COMMUNICATIONS_ENABLED_CHANNELS=whatsapp`.  
5. Send **one** template message; store wamid prefix.  
6. Confirm delivery webhook; unsigned/bad HMAC → 401; wallet reconcile.  
7. Disable channel (`none`) after proof unless pilot continues.  
8. Sign Live Provider Verified only after delivery + billing reconcile.

---

## Wallet funding for proofs

Use Super Admin `/admin/communications-wallet` (reason + reference + confirm).  
Do **not** use Razorpay dealer top-up (deferred).

---

## Explicit blockers

If staging host, allowlist, credentials, or operator approval is missing → **BLOCKED**. Do not fabricate PASS.
