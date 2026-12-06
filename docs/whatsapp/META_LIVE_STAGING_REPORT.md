# Meta Live Staging Certification Report

**Infrastructure readiness commit:** _(filled after commit)_  
**Prior certification audit commit:** `c5399dd`  
**Date:** 2026-12-06  
**Objective:** Prepare staging infrastructure for real Meta WhatsApp Cloud API certification.  
**Final decision: BLOCKED** (infrastructure gates in place; real Meta traffic still not verified)

This report does **not** claim Meta Graph verification, live send/receive PASS, or production readiness. Automated fixture tests and env diagnostics are **not** live Meta certification.

---

## Infrastructure readiness (this change set)

### Delivered

| Item | Status |
|------|--------|
| Server-side env validation (`getWhatsAppPlatformEnvDiagnostics`) | **Shipped** |
| Live READY gate requires platform + tenant (no false READY) | **Shipped** |
| Demo mode independent of Meta secrets | **Shipped** |
| Admin health report UI `/admin/whatsapp` + API `/api/admin/whatsapp/health` | **Shipped** |
| Dealer status includes `live_ready` / `staging_certification` / blockers | **Shipped** |
| Diagnostics never return secret values | **Shipped** (covered by tests) |
| Browser-exposed `NEXT_PUBLIC_*` Meta secrets fail closed | **Shipped** |
| Production credentials / production deploy of live WA | **Not changed / not deployed** |

### Admin connection health report fields

- Provider mode (`COMMUNICATIONS_PROVIDER_MODE`)
- Configuration status (presence/strength of required env — no values)
- Webhook health (path, signature enforced, verify token configured)
- Per-tenant WABA / phone / token configured flags
- Token encryption decrypt ok / fail (boolean only)
- Last connection test, last inbound, last outbound (live provider id), last template sync, last error
- `live_ready` / `staging_certification` (`BLOCKED` \| `READY_FOR_META_TRAFFIC`)

`READY_FOR_META_TRAFFIC` means **only** that platform secrets + a connected live tenant look complete in our gates. It is **not** a claim that Meta has verified send/receive.

---

## Step 1 — Environment audit

### Sources inspected

| Source | Result |
|--------|--------|
| Process environment (local agent) | No WhatsApp / Meta / `PORTAL_CREDENTIALS_KEY` vars |
| `.env.local` | No WA Meta secrets (OIDC-related only in prior audit) |
| `.env.vercel.production` / `.env.vercel.prod` | Prisma DB + `COMMUNICATIONS_PROVIDER_MODE=live`; **no** WA secrets |
| `.env.staging` | **Missing** (template: `.env.staging.example`) |
| `vercel env ls` | CLI not available in this session (`vercel: command not found`) |

### Required variables (presence only — values never printed)

| Variable | Present in pulled prod env? | Required for live READY | Notes |
|----------|----------------------------|-------------------------|-------|
| `PORTAL_CREDENTIALS_KEY` | **No** | Yes | Encrypts dealer WhatsApp access tokens |
| `WHATSAPP_APP_SECRET` | **No** | Yes | X-Hub-Signature-256 |
| `WHATSAPP_REQUIRE_SIGNATURE` | **No** | Yes | Must be `1` / `true` |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` / `WHATSAPP_VERIFY_TOKEN` | **No** | Yes (either) | Platform webhook GET challenge |
| `META_APP_ID` | **No** | No | Embedded Signup UI only |
| `META_APP_SECRET` | **No** | No | Embedded Signup code exchange |
| `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` | **No** | No | Often pending App Review |
| `COMMUNICATIONS_PROVIDER_MODE` | Yes = `live` | Boot mode only | Not a substitute for Meta WA credentials |
| `COMMUNICATIONS_ENABLED_CHANNELS` | Yes = `none` | — | Fail-closed until providers ready |
| Staging Postgres / dedicated staging host | **Not confirmed** | Yes for Meta traffic | Do not reuse production dealer tokens |

### Credential separation

| Environment | Expectation |
|-------------|-------------|
| Development | Demo/mock; optional local Meta test app |
| Staging | Dedicated Meta **test** WABA + phone + tokens; staging-only secrets |
| Production | Separate credentials — **not modified** by this work |

### Webhook / Meta console

- Callback URL expected: `https://<staging-host>/api/webhooks/whatsapp`
- Signature enforcement: required via `WHATSAPP_REQUIRE_SIGNATURE=1` for `platform_live_ready`
- **Not verified against Meta** — no staging host + Meta App webhook subscription confirmed in this session

### Audit verdict

**FAIL / BLOCKED** for Meta certification — operator must set staging secrets and connect a test WABA. Infrastructure now **refuses** to report LIVE READY without those gates.

---

## Step 2 — Real connection

| Check | Result | Evidence |
|-------|--------|----------|
| Validate Meta App ID / App Secret | **BLOCKED** | Not present in staging env |
| Validate WABA + Phone Number IDs | **BLOCKED** | No connected live tenant |
| Validate access token | **BLOCKED** | — |
| Webhook verification (Meta GET challenge) | **BLOCKED** | No staging callback proven |
| Template synchronization (Graph) | **NOT RUN** | — |
| Connection status accuracy | **Code gate only** | Admin report reflects DB + env; not Meta live proof |

---

## Step 3 — Live messaging tests

Authorized test recipients were **not available**. All items **BLOCKED / NOT RUN**:

| Test | Result | Meta message ID / webhook evidence |
|------|--------|-------------------------------------|
| Send approved template | BLOCKED | None |
| Verify Meta API message ID | BLOCKED | None |
| Receive actual WhatsApp reply | BLOCKED | None |
| Conversation creation | BLOCKED | None |
| Delivered / read / failed callbacks | BLOCKED | None |
| Attachment handling (live) | BLOCKED | None |
| 24h window restrictions (live) | BLOCKED | None |
| Free-form rejection outside window (live) | BLOCKED | None |

No send API response bodies, inbound webhook payloads, or status callbacks are attached — **none were captured**.

---

## Step 4 — Multi-tenant verification

| Check | Result |
|-------|--------|
| Two separate test tenants connected | **BLOCKED** |
| Inbound maps to correct tenant | **BLOCKED** |
| Outbound uses correct WABA | **BLOCKED** |
| Template sync tenant-specific | **BLOCKED** |
| No cross-tenant access | **BLOCKED** |

Code-level isolation exists (phone_number_id / waba_id routing); it is **not** certified with live traffic.

---

## Step 5 — Security and resilience

| Check | Result |
|--------|--------|
| Reject invalid webhook signatures | Fixture coverage + `WHATSAPP_REQUIRE_SIGNATURE` gate; **not** re-proven against live Meta POST |
| Credential encryption | `PORTAL_CREDENTIALS_KEY` required for platform_live_ready; decrypt ok/fail boolean in health report |
| Secrets never in browser | `NEXT_PUBLIC_*` Meta secret names fail closed if set |
| Secrets never in health JSON | Covered by automated tests (assert values absent) |
| Duplicate inbound / out-of-order status | Fixture / code paths; **not** live-proven |
| Revoked access tokens / tenant disconnect | **NOT RUN** |

---

## Step 6 — Automated readiness tests (not live proof)

```
npm run test:whatsapp
```

Coverage added for infrastructure gates:

| Scenario | Expected |
|----------|----------|
| Missing credentials | `platform_live_ready=false`, demo allowed |
| Invalid / weak credentials | `platform_live_ready=false` |
| Incomplete config (signature unset) | blocked |
| Demo mode without Meta secrets | `demo_ok=true`, `live_ready=false` |
| Live mode without Meta configuration | `staging_certification=BLOCKED`, no false READY |
| Strong platform env only | still `live_ready=false` until tenant connected |
| Health JSON | no secret values |

These tests use **mock/demo/fixture** paths and **must not** be interpreted as Meta staging certification.

---

## Failed prerequisites & remediation

| Gap | Remediation (operator) |
|-----|------------------------|
| No `PORTAL_CREDENTIALS_KEY` | Set strong random ≥32 chars in **staging** secret manager |
| No `WHATSAPP_APP_SECRET` | From Meta App → set on staging; enable `WHATSAPP_REQUIRE_SIGNATURE=1` |
| No webhook verify token | Set `WHATSAPP_WEBHOOK_VERIFY_TOKEN`; configure Meta callback to staging URL |
| No dealer access token / phone / WABA | Connect Meta **test** WABA + test number on `/portal/whatsapp` |
| No Embedded Signup config | Optional until App Review: `META_APP_ID`, `META_APP_SECRET`, `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` |
| No staging host evidence | Provide HTTPS staging URL with webhook reachable from Meta |
| Dedicated staging env | Use `.env.staging.example` as checklist; do not reuse production dealer tokens |

After remediation: open `/admin/whatsapp`, confirm `platform_live_ready` and a tenant `overall_live_ready`, then re-run Meta traffic Steps 2–5 and paste **redacted** Graph `messages[0].id` values and webhook timestamps into a dated follow-up.

---

## Final staging decision

| Gate | Decision |
|------|----------|
| Infrastructure readiness code | **Shipped** (this change set) |
| Environment ready for Meta | **FAIL** (secrets still absent) |
| Real Meta send/receive evidence | **NONE** |
| False LIVE READY without Meta config | **Prevented** by gates + tests |
| **STAGING CERTIFICATION** | **BLOCKED** |

**Do not deploy WhatsApp live functionality to production** on the basis of this report. Do not change production credentials for this work. Explicit production approval remains required after a future report that includes actual Meta traffic evidence.
