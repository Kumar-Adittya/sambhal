# Provider readiness matrix

Date: 2026-12-05 (Phase 10 staging pilot prep)  
Statuses: **PASS** | **FAIL** | **BLOCKED**  
Rule: Do **not** mark Live Provider Verified from mocks. Independent channels may be proven one at a time.

Related: [`STAGING_VERIFICATION.md`](./STAGING_VERIFICATION.md), [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md), [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md), [`PHASE_10_STAGING_PILOT_REPORT.md`](./PHASE_10_STAGING_PILOT_REPORT.md).

---

## Shared staging gates (all providers)

| Prerequisite | Owner | Status | Notes |
|---|---|---|---|
| Staging HTTPS URL | DevOps | **BLOCKED** | Not available in agent session |
| Staging Postgres + backup | DevOps/DBA | **BLOCKED** | No `DATABASE_URL` |
| Migration 022 applied | DevOps | **BLOCKED** | See [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md) |
| Secret store (not git) | DevOps | **BLOCKED** | Use `.env.staging.example` |
| `COMM_DISPATCH_SECRET` (≥16, non-placeholder) | DevOps | **BLOCKED** | Cron header `x-sambhal-webhook-secret` |
| `COMMUNICATIONS_PROVIDER_MODE=live` | DevOps | **BLOCKED** | Host only |
| `COMMUNICATIONS_ENABLED_CHANNELS` empty / `none` | DevOps | **PASS** (code) | Fail-closed: empty disables all on live hosts |
| `COMM_STAGING_MAX_BATCH=1` | DevOps | **PASS** (code) | Enforced in dispatch + WA queue |
| Allowlists set | QA | **BLOCKED** | Internal recipients only |
| Admin + pilot dealer accounts | Ops | **BLOCKED** | Admin credits via `/admin/communications-wallet` |
| Active pricing for enabled channel | Finance | **BLOCKED** | Draft seeds ignored in live mode |
| Razorpay wallet top-up | — | **Deferred** | Not required |

---

## A. Amazon SES (email)

| Check | Env / artifact | Status |
|---|---|---|
| AWS credentials / region | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` | **BLOCKED** |
| Verified sender identity | `SES_FROM_EMAIL` | **BLOCKED** |
| Sandbox vs production sending | AWS console | **BLOCKED** |
| SPF / DKIM / DMARC | DNS | **BLOCKED** |
| Bounce/complaint webhook | `/api/webhooks/ses` + `SES_WEBHOOK_SECRET` | **BLOCKED** (route **PASS** code) |
| Development Verified | SES SDK + tests | **PASS** |
| Staging Verified | Host proof | **BLOCKED** |
| Live Provider Verified | Authorized send + delivery + wallet | **BLOCKED** |

Enable only after Live Provider Verified: `COMMUNICATIONS_ENABLED_CHANNELS=email`.

---

## B. MSG91 (SMS)

| Check | Env / artifact | Status |
|---|---|---|
| API auth | `MSG91_AUTH_KEY` | **BLOCKED** |
| Sender ID | `MSG91_SENDER_ID` | **BLOCKED** |
| DLT template / flow | `MSG91_TEMPLATE_ID` + PE ID on file | **BLOCKED** |
| DLR webhook | `/api/webhooks/msg91` + `MSG91_WEBHOOK_SECRET` | **BLOCKED** (route **PASS** code) |
| Verified / active pricing | `provider_pricing` status=`active` | **BLOCKED** |
| Development Verified | Live hard-fail + mock suite | **PASS** |
| Staging Verified | Host proof | **BLOCKED** |
| Live Provider Verified | Authorized SMS + DLR + wallet | **BLOCKED** |

Enable only after Live Provider Verified: `COMMUNICATIONS_ENABLED_CHANNELS=sms`.

---

## C. Meta WhatsApp (Cloud API)

| Check | Env / artifact | Status |
|---|---|---|
| Meta app | `META_APP_ID`, `META_APP_SECRET` | **BLOCKED** |
| Embedded Signup config | `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` | **BLOCKED** |
| Webhook HMAC | `WHATSAPP_APP_SECRET`, `WHATSAPP_REQUIRE_SIGNATURE=1` | **PASS** (code) / **BLOCKED** (live) |
| Verify token | `WHATSAPP_WEBHOOK_VERIFY_TOKEN` or per-account | **BLOCKED** |
| Test WABA + phone | `wa_credentials` / `account_wa` | **BLOCKED** |
| Approved test template | Meta / WABA admin | **BLOCKED** |
| Verified / active pricing | `provider_pricing` | **BLOCKED** |
| Development Verified | Signatures + non-billable demo | **PASS** |
| Staging Verified | Host proof | **BLOCKED** |
| Live Provider Verified | Authorized WA + delivery + wallet | **BLOCKED** |

Enable only after Live Provider Verified: `COMMUNICATIONS_ENABLED_CHANNELS=whatsapp`.

---

## Independent enablement rule

Providers do **not** all need to pass before testing one channel.

1. Keep `COMMUNICATIONS_ENABLED_CHANNELS` empty or `none`.  
2. Complete readiness + live proof for **one** channel.  
3. Set `COMMUNICATIONS_ENABLED_CHANNELS` to that single channel.  
4. Run internal pilot for one dealer with `COMM_STAGING_MAX_BATCH=1`.  
5. Pause / set back to `none` when done.
