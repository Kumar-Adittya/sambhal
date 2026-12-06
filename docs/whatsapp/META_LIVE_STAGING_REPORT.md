# Meta Live Staging Certification Report

**Commit:** `4148450`  
**Date:** 2026-12-06  
**Objective:** Verify WhatsApp Inbox against real Meta Cloud API traffic.  
**Final decision: BLOCKED**

This report does **not** claim staging PASS. No Meta Graph send/receive, webhook, or delivery evidence was obtained. Automated fixture/mock tests are recorded separately and are **not** live verification.

---

## Step 1 — Environment audit

### Sources inspected

| Source | Result |
|--------|--------|
| Process environment | No WhatsApp / Meta / `PORTAL_CREDENTIALS_KEY` vars |
| `.env.local` | Only `VERCEL_OIDC_TOKEN` (not WA) |
| `.env.vercel.production` / `.env.vercel.prod` | Prisma DB + communications mode; **no** WA secrets |
| `.env.staging` | **Missing** |
| `vercel env ls` | Failed (`fetch failed`) — could not list remote secrets interactively |

### Required variables (presence only — values never printed)

| Variable | Present in pulled prod env? | Notes |
|----------|----------------------------|-------|
| `PORTAL_CREDENTIALS_KEY` | **No** | Required to encrypt dealer tokens |
| `WHATSAPP_APP_SECRET` | **No** | Required for webhook signature |
| `WHATSAPP_REQUIRE_SIGNATURE` | **No** | Must be `1` for staging/prod |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` / `WHATSAPP_VERIFY_TOKEN` | **No** | Platform webhook GET challenge |
| `META_APP_ID` | **No** | Embedded Signup |
| `META_APP_SECRET` | **No** | Embedded Signup |
| `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` | **No** | Embedded Signup |
| `COMMUNICATIONS_PROVIDER_MODE` | Yes = `live` | Boot gate only; not Meta WA credentials |
| `COMMUNICATIONS_ENABLED_CHANNELS` | Yes = `none` | Channels fail-closed (expected until providers ready) |
| Staging Postgres / dedicated staging host | **Not confirmed** | No `.env.staging`; Prisma `db.prisma.io` only |

### Webhook / Meta console

- Callback URL expected: `https://<staging-host>/api/webhooks/whatsapp`
- **Not verified** — no staging host + Meta App webhook subscription confirmed in this session
- Production credentials were **not** used for any Meta API call (none available to use)

### Audit verdict

**FAIL / BLOCKED** — cannot proceed to live connection or messaging tests without operator-supplied Meta + encryption secrets and a reachable staging HTTPS endpoint.

---

## Step 2 — Real connection

| Check | Result | Evidence |
|-------|--------|----------|
| Connect Meta test WABA | **BLOCKED** | No access token / WABA credentials in env |
| Register/connect test phone number | **BLOCKED** | — |
| Connection test (`testWaConnection`) | **NOT RUN** | Would fabricate status if invented |
| Sync approved templates | **NOT RUN** | — |
| Record WABA ID / Phone Number ID | **N/A** | Nothing connected |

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
|-------|--------|
| Invalid webhook signatures | Fixture coverage exists in automated tests; **not** re-proven against live Meta POST |
| Duplicate inbound events | Fixture / unique index path; **not** live-proven |
| Out-of-order status updates | Monotonic rank in code; **not** live-proven |
| Revoked access tokens | **NOT RUN** |
| Tenant disconnection | **NOT RUN** |
| Credentials absent from logs/API responses | Code paths return hints only; **no live API response inspected** |

---

## Step 6 — Evidence pack

| Artifact | Status |
|----------|--------|
| Actual send API response | **Missing** |
| Actual inbound webhook | **Missing** |
| Delivery/read status | **Missing** |
| Template synchronization (Graph) | **Missing** |
| Multi-tenant isolation (live) | **Missing** |

### Automated regression (not live proof)

Executed after this audit (PGlite / fixture suite):

```
npm run test:whatsapp
# Expected: pass count from suite including meta-live fixtures
```

These tests use **mock/demo/fixture** paths and **must not** be interpreted as Meta staging certification.

---

## Failed prerequisites & remediation

| Gap | Remediation (operator) |
|-----|------------------------|
| No `PORTAL_CREDENTIALS_KEY` | Set strong random ≥32 chars in staging secret manager |
| No `WHATSAPP_APP_SECRET` | From Meta App → set on staging; enable `WHATSAPP_REQUIRE_SIGNATURE=1` |
| No webhook verify token | Set `WHATSAPP_WEBHOOK_VERIFY_TOKEN`; configure Meta callback to staging URL |
| No dealer access token / phone / WABA | Connect Meta **test** WABA + test number on `/portal/whatsapp` |
| No Embedded Signup config | Optional until App Review: `META_APP_ID`, `META_APP_SECRET`, `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` |
| No staging host evidence | Provide HTTPS staging URL with webhook reachable from Meta |
| Dedicated staging env file | Create staging project env (do not reuse production dealer tokens) |

After remediation, re-run Steps 2–5 and paste redacted Graph `messages[0].id` values and webhook timestamps into this report (or a dated follow-up).

---

## Final staging decision

| Gate | Decision |
|------|----------|
| Code on `main` @ `4148450` | Present (prior Meta live implementation) |
| Environment ready for Meta | **FAIL** |
| Real Meta send/receive evidence | **NONE** |
| **STAGING CERTIFICATION** | **BLOCKED** |

**Do not deploy to production** for live WhatsApp on the basis of this report. Explicit production approval remains required after a future report that includes actual Meta traffic evidence.
