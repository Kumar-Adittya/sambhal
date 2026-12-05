# Staging verification guide

Purpose: controlled staging checks for SMS, Email, WhatsApp, and admin-managed wallet credits.  
**No unrestricted promotional campaigns. No production deploy. No real-customer messaging.**

| Doc | Purpose |
|---|---|
| [`PHASE_10_STAGING_PILOT_REPORT.md`](./PHASE_10_STAGING_PILOT_REPORT.md) | Phase 10 PASS/FAIL/BLOCKED summary |
| [`PROVIDER_READINESS_MATRIX.md`](./PROVIDER_READINESS_MATRIX.md) | Per-provider readiness |
| [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md) | Exact owner commands |
| [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md) | Single-recipient proofs + operator approval |
| [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md) | Backup / recovery |

Code baseline (local; not live verification):

| Check | Result |
|---|---|
| Communications + billing suites | Local PASS (see Phase 10 report) |
| Empty/`none` channels fail-closed on live | **PASS** (code) |
| Allowlist + max batch | **PASS** (code) |
| Live provider proof | **BLOCKED** until host + credentials + operator approval |

---

## Staging environment rules

1. Dedicated staging host (not production).  
2. Secrets in secret store only — never commit.  
3. `COMMUNICATIONS_PROVIDER_MODE=live` only after env validation.  
4. **`COMMUNICATIONS_ENABLED_CHANNELS` empty or `none` disables all dispatch on live hosts.** Enable one channel after Live Provider Verified.  
5. Allowlists + `COMM_STAGING_MAX_BATCH=1`.  
6. Activate only verified pricing for the channel under test.  
7. Fund wallet via Super Admin (`/admin/communications-wallet`). Razorpay top-up **deferred**.  
8. Register staging webhooks before any send.  
9. Written operator approval before each live single-recipient proof.

Template: [`.env.staging.example`](../../.env.staging.example)  
Preflight: `npm run verify:communications-staging`

```bash
COMMUNICATIONS_PROVIDER_MODE=live
COMMUNICATIONS_ENABLED_CHANNELS=none
COMM_STAGING_MAX_BATCH=1
COMM_STAGING_ALLOWLIST_EMAILS=qa@yourcompany.com
COMM_STAGING_ALLOWLIST_PHONES=9198XXXXXXXX
COMMUNICATIONS_WALLET_TOPUP_ENABLED=0
WHATSAPP_REQUIRE_SIGNATURE=1
```

---

## Preflight (every staging session)

- [ ] Migration `022_communications_production_hardening.sql` applied (backup first)  
- [ ] `npm run verify:communications-staging` reports helper PASS  
- [ ] Channels empty/`none` until a proof is authorized  
- [ ] Allowlist documented (purpose only)  
- [ ] Pilot dealer wallet credited by admin  
- [ ] Operator approval ready  

---

## SES verification checklist

Do **not** mark Live Provider Verified until an authorized test email is delivered and events reconcile.

| Step | Owner | Status | Evidence (no secrets) |
|---|---|---|---|
| AWS account access for staging | | | Account ID / alias only |
| SES region matches `AWS_REGION` | | | e.g. `ap-south-1` |
| Sending identity verified | | | Identity name |
| SPF / DKIM / DMARC | | | |
| Sandbox exit **or** verified recipients | | | |
| `SES_FROM_EMAIL` matches identity | | | |
| `SES_WEBHOOK_SECRET` strong | | | Present / absent only |
| Event destination → `/api/webhooks/ses` | | | URL only |
| Operator approval + one allowlisted send | | | MessageId prefix |
| Delivery notification received | | | Event id prefix |
| Bounce/complaint updates suppression | | | |
| Wallet settled; not simulated | | | Ledger row ids |

---

## MSG91 verification checklist

Transactional / approved test templates only. **No promotional blasts.**

| Step | Owner | Status | Evidence |
|---|---|---|---|
| MSG91 staging account | | | |
| `MSG91_AUTH_KEY` present | | | Present only |
| Sender header approved | | | Sender ID |
| DLT PE ID + approved template = `MSG91_TEMPLATE_ID` | | | Template id |
| Destination = internal test MSISDN | | | Last 4 digits |
| Operator approval + live accept | | | Id prefix |
| DLR `/api/webhooks/msg91` with secret | | | HTTP 200 |
| Unauthorized callback 401 | | | |
| Duplicate event_id ignored | | | |
| Wallet settle/release correct | | | |

---

## WhatsApp verification checklist

| Step | Owner | Status | Evidence |
|---|---|---|---|
| Meta staging app | | | App id |
| Business / WABA / phone | | | Phone id suffix |
| Embedded Signup or manual credentials | | | |
| `WHATSAPP_APP_SECRET` HMAC enforced | | | |
| Approved **test** template | | | Template name |
| Operator approval + one allowlisted send | | | wamid prefix |
| Invalid signature → 401 | | | |
| Delivery webhook applied | | | |
| Wallet reconcile | | | |

---

## Razorpay (wallet top-up)

**Deferred – future self-service wallet recharge enhancement.**  
Not required for staging pilot. SaaS subscription Razorpay (if used) is separate.

---

## Pricing verification

Use [`PRICING_VERIFICATION_SHEET.md`](./PRICING_VERIFICATION_SHEET.md). Promote to `active` only after dual review. Live mode ignores draft seeds.

---

## Evidence capture (safe)

UTC · channel · campaign id · provider id **prefix** · wallet before/after · webhook status · Pass/Fail · operator.  
Never paste tokens, keys, or full phone numbers into git.
