# End-to-End / Automated Test Results

**Date:** 2026-12-06  
**Environment:** Local agent — `DATABASE_URL` unset → PGlite / fixture mode unless noted.  
**Rule:** Mock/fixture results are **not** live provider proof.

---

## 1. Mock / fixture automated suites (this session)

| Suite | Command | Exit | Pass | Fail | Cancelled | Layer |
|-------|---------|-----:|-----:|-----:|----------:|-------|
| WhatsApp + inbox | `npm run test:whatsapp` | 0 | 43 | 0 | 0 | Fixture |
| Portals | `npm run test:portals` | 0 | 94 | 0 | 0 | Fixture |
| Communications | `npm run test:communications` | 0 | 41 | 0 | 0 | Mock providers |
| Phase 9b security/jobs/privacy | `npm run test:phase9b` | 0 | 15 | 0 | 0 | Fixture |
| Journeys | `npm run test:journeys` | 0 | 5 | 0 | 0 | Fixture |
| Billing (combined scripts) | `npm run test:billing` | 1 | 10 | 0 | 13 | Fixture — **suite aborted** (assertion in phase9 hook) |

**Aggregate fixture pass (excluding cancelled billing):** 198 passing assertions/tests across listed green suites.

---

## 2. Local integration (same process)

Same as above — no external Meta/MSG91/SES/Razorpay calls evidenced in these runs (`COMMUNICATIONS_PROVIDER_MODE=mock` for communications).

---

## 3. Provider sandbox tests

| Provider | Result |
|----------|--------|
| Meta WhatsApp sandbox | **Not run** — credentials absent |
| Meta Ads sandbox | **Not run** |
| MSG91 / SES | **Not run** |
| Razorpay test mode | **Not run** |
| Portal partner sandboxes | **Not run** |

---

## 4. Real staging provider tests

| Workflow | Result | Evidence |
|----------|--------|----------|
| WA probe / template / inbound | **Blocked** | `docs/whatsapp/META_LIVE_*` |
| Campaign live send | **Blocked** | Channels fail-closed / no secrets |
| Portal live publish | **Blocked** | Adapters awaiting approval |
| Multi-tenant live | **Blocked** | No staging tenants with live providers |
| Subscription Razorpay live | **Blocked** | — |

---

## 5. Production smoke tests

**Not run** — production deploy of live channels not authorized; do not modify production data.

---

## Workflow coverage map (code vs evidence)

| Master workflow | Automated fixture | Staging live |
|-----------------|-------------------|--------------|
| 1 New tenant onboarding | Partial (admin tenants, entitlements) | Blocked |
| 2 Lead acquisition via portal | Portals suite (webhook normalize) | Blocked |
| 3 Campaign execution | Communications mock | Blocked |
| 4 Property portal integration | Portals demo publish | Blocked |
| 5 Multi-tenant isolation | Portals isolation tests | Blocked live |
| 6 Subscription enforcement | Billing/phase9 (flake) | Blocked payments |

---

## Release gate recommendation

| Gate | Status |
|------|--------|
| Fixture regression (WA, portals, communications, security) | **Pass** (this session) |
| Billing suite stability | **Fail / unstable** — fix cancelled tests |
| Sandbox provider | **Blocked** |
| Staging live | **Blocked** |
| Production smoke | **Not started** |
