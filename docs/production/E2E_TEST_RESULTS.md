# End-to-End / Automated Test Results

**Updated:** 2026-12-06 (hardening milestone)  
**Environment:** Local agent — `DATABASE_URL` unset → PGlite / fixture mode unless noted.  
**Rule:** Mock/fixture results are **not** live provider proof.

---

## 1. Mock / fixture automated suites (this session)

| Suite | Command | Exit | Pass | Fail | Cancelled | Layer |
|-------|---------|-----:|-----:|-----:|----------:|-------|
| Billing | `npm run test:billing` | 0 | 23 | 0 | 0 | Fixture (**stabilized**) |
| Object storage + leases | `npm run test:storage` | 0 | 3 | 0 | 0 | Fixture |
| WhatsApp + inbox | `npm run test:whatsapp` | 0 | 43 | 0 | 0 | Fixture |
| Portals | `npm run test:portals` | 0 | 94 | 0 | 0 | Fixture |
| Communications | `npm run test:communications` | 0 | 41 | 0 | 0 | Mock providers |
| Voice (unit+integration) | `npm run test:voice` | 0 | 14 | 0 | 0 | Mock |
| Voice certification | `npm run test:voice:cert` | 0 | 18 | 0 | 0 | Mock (+ Exotel skip) |
| Phase 9b security/jobs/privacy | `npm run test:phase9b` | 0 | 15 | 0 | 0 | Fixture |
| Journeys | `npm run test:journeys` | 0 | 5 | 0 | 0 | Fixture |

**Aggregate green:** 224+ tests across suites above (voice cert counts recorded after suite run).

---

## 2. Provider sandbox / staging live

| Provider | Result |
|----------|--------|
| Razorpay test mode | **Not run** — keys not supplied (webhook idempotency covered in fixture) |
| Meta WhatsApp / Ads | **Blocked** — no secrets |
| MSG91 / SES | **Blocked** — mock only |
| Exotel voice | **Blocked** — no staging credentials in this environment; mock cert only |
| Portal partners | **Blocked** — no partner credentials |
| S3 object storage | **Not run** — uses local driver in CI; configure `S3_BUCKET` for sandbox verify |

---

## 3. Production smoke

**Not run** — no production deploy / credential changes.

---

## Release gate snapshot

| Gate | Status |
|------|--------|
| Billing suite | **AUTOMATED_TESTED** |
| Storage (local) | **AUTOMATED_TESTED** |
| Dispatch lease + cron config | **IMPLEMENTED** / cron secret **BLOCKED** ops |
| Fixture regression (WA, portals, communications, security, journeys) | **AUTOMATED_TESTED** |
| Staging live providers | **BLOCKED** |
| PRODUCTION_READY | **NO** |
