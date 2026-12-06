# Meta Live Staging Certification Report

**Phase 4 evidence ledger:** see [`META_LIVE_CERTIFICATION_EVIDENCE_2026-12-06.md`](./META_LIVE_CERTIFICATION_EVIDENCE_2026-12-06.md)  
**Phase 3 commit:** `009b07d`  
**Infrastructure readiness commits:** `88bd642` / `fcc292c`  
**Prior audit base:** `c5399dd`  
**Date:** 2026-12-06  
**Session timestamp (UTC):** 2026-12-06T04:00:00Z (report generation; see per-check times below)  
**Objective:** Complete operator-side staging configuration and establish genuine Meta connectivity.  
**Final decision: BLOCKED** (ledger shipped; still no real Meta traffic)

This report does **not** claim Meta Graph verification PASS, Live Certified, or production readiness. No Meta traffic was fabricated. Production credentials were not used or changed.

---

## Certification states (separate)

| State | Meaning | This session |
|-------|---------|--------------|
| **Configuration Ready** | Platform env gates + tenant WABA/phone/token decryptable | **FAIL** — platform Meta/encryption secrets absent |
| **Connection Verified** | Successful Meta Graph phone lookup persisted | **FAIL** — no credentials to call Graph |
| **Live Certified** | Real inbound + outbound Meta `provider_message_id` + template sync | **FAIL** — no traffic evidence (never granted from config alone) |

Highest state achieved: **NOT_READY**

Admin UI: `/admin/whatsapp` · API: `GET /api/admin/whatsapp/health` · Probe: `POST /api/admin/whatsapp/probe`

---

## A — Admin readiness improvements

| Field | Status |
|-------|--------|
| Platform configuration readiness | Displayed |
| Tenant configuration readiness | Displayed |
| Meta API connection status | Displayed (`demo` / `not_tested` / `failed` / `verified`) |
| Webhook verification status | Displayed (`not_configured` / `configured_unverified` / `inbound_evidence`) |
| Phone number registration status | Displayed (`missing` / `configured` / `verified_display`) |
| Template synchronization status | Displayed |
| Last successful inbound | Displayed (+ sanitized message id when present) |
| Last successful outbound | Displayed (+ sanitized message id when present) |
| Last error (sanitized) | Displayed — tokens/blobs redacted |

---

## B — Meta connectivity (authorized staging credentials)

### Credential availability audit (presence only)

| Source | WhatsApp / Meta secrets |
|--------|-------------------------|
| Process env (agent) | **All absent** |
| `.env.local` | **No WA/Meta keys** |
| `.env.staging` | **File missing** |
| `.env.vercel.production` / `.env.vercel.prod` | Communications mode only; **no** WA/Meta keys |
| Vercel project `sambhal` (`prj_Les3qjn18rVaOeBPzkfvpRkkCzip`) env list | **No** `PORTAL_CREDENTIALS_KEY`, `WHATSAPP_*`, `META_*` keys |
| Vercel custom environments | **None** |
| Production credentials | **Not used** (constraint) |

### Connectivity checks

| Check | Result | Evidence |
|-------|--------|----------|
| Validate Meta access token | **BLOCKED** | No staging access token available |
| Retrieve WABA information | **BLOCKED** | No WABA id + token |
| Retrieve registered phone number | **BLOCKED** | No phone number id + token |
| Verify webhook subscription | **BLOCKED** | No staging HTTPS callback proven; verify token unset on runtime |
| Synchronize approved templates | **BLOCKED** / **NOT RUN** | Would require live Graph; probe refuses without creds |
| Record successful connectivity checks | **NONE** | `probeMetaConnectivity` returns `attempted: false` without credentials |

Probe behavior without credentials (automated): `attempted=false`, all `ok=false`, blockers include missing token/WABA/phone — **no fabricated success**.

---

## C — Real messaging verification (Meta test numbers)

Authorized Meta test numbers / recipients: **not available** in this environment.

| Test | Result | Sanitized message ID / webhook timestamp |
|------|--------|------------------------------------------|
| Send approved template | **BLOCKED** | None |
| Capture Meta message ID | **BLOCKED** | None |
| Receive actual WhatsApp reply | **BLOCKED** | None |
| Verify inbound webhook processing | **BLOCKED** | None |
| Verify delivery/read callbacks | **BLOCKED** | None |
| Verify tenant mapping | **BLOCKED** | None |
| Outside-24h template enforcement (live) | **BLOCKED** | Fixture coverage only — not live |

---

## D — Evidence pack

| Artifact | Status |
|----------|--------|
| Timestamped Graph API verification | **Missing** — no authorized staging token |
| Sanitized outbound message IDs | **Missing** |
| Sanitized inbound message IDs | **Missing** |
| Webhook event timestamps | **Missing** |
| Template synchronization results | **Missing** |
| Test recipient / tenant identifiers | **N/A** — no live tenants connected |

### Automated regression (not live proof)

```
npm run test:whatsapp
```

Includes staging readiness + Meta probe negative path + sanitize diagnostics. **Must not** be read as Meta certification.

---

## E — Constraints honored

| Constraint | Honored |
|------------|---------|
| Never fabricate Meta traffic | Yes |
| Never expose credentials | Yes |
| Never use production credentials | Yes |
| Do not contact real customers | Yes |
| Do not mark Live Certified from config alone | Yes (code + tests) |
| Preserve demo mode | Yes |
| Run WhatsApp regression tests | Yes (see commit notes) |

---

## Failed prerequisites & remediation

| Gap | Operator action |
|-----|-----------------|
| Staging Meta secrets | Set on a **dedicated staging** env (not production): `PORTAL_CREDENTIALS_KEY`, `WHATSAPP_APP_SECRET`, `WHATSAPP_REQUIRE_SIGNATURE=1`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` |
| Dealer test WABA | Connect Meta **test** WABA + phone on `/portal/whatsapp` for a staging tenant |
| Webhook | Point Meta App callback to `https://<staging-host>/api/webhooks/whatsapp` |
| Connectivity | `POST /api/admin/whatsapp/probe` with `{ "account_id": "<staging-tenant>" }` |
| Messaging | Send approved template to Meta **test** numbers only; capture sanitized `wamid…` ids + webhook times into a dated follow-up |
| Live Certified | Only after inbound + outbound provider message ids + template sync appear on `/admin/whatsapp` |

---

## Final staging decision

| Gate | Decision |
|------|----------|
| Admin three-state readiness UI/API | **Shipped** |
| Configuration Ready | **FAIL** |
| Connection Verified | **FAIL** |
| Live Certified | **FAIL** |
| Real Meta send/receive evidence | **NONE** |
| **STAGING CERTIFICATION** | **BLOCKED** |

**Do not deploy WhatsApp live functionality to production** on the basis of this report. Re-run Phase 3 after staging secrets and Meta test numbers are supplied; paste redacted Graph ids and webhook timestamps into a dated addendum.
