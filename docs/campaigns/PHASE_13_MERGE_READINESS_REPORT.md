# Phase 13 – Final merge readiness audit

Date: 2026-12-05  
Branch: `feature/communication`  
Base reviewed: `7bc28b8` (+ Phase 13 hardenings in this commit)  
Verdict: **PASS for merge of communications work** — **do not deploy live sends** without staging host secrets / provider proof. **Not merged** by this phase.

## Scope

Security, migration 023, regression, and release-readiness audit before merging `feature/communication` → `main`. Evidence from code + tests only (not documentation claims alone). No deploy, no live provider enablement, no merge executed here.

## 1. Prior security hardening (verified)

| Claim | Result | Evidence |
|---|---|---|
| Empty staging allowlists fail closed on production-like/live | **PASS** (hardened in Phase 13) | `stagingAllowlistRequired()` + `staging_allowlist_required` when live/prod-like and allowlists unset; opt-out via `COMM_REQUIRE_STAGING_ALLOWLIST=0`. Test in `enforces staging allowlist and max batch`. |
| Local mock/dev remains usable | **PASS** | Unset allowlists + mock/non-live → `stagingRecipientBlocked` returns `null`; mock dispatch still accepts. |
| Empty `COMMUNICATIONS_ENABLED_CHANNELS` fail-closed on live | **PASS** | `channelEnabled` in `env.ts`; test `honours independent channel kill switches`. |
| Production demo seeding blocked on all bootstrap paths | **PASS** (hardened) | `isDemoBootstrapAllowed()` gates `ensureSeeded`, `seedDemoData`, `ensurePortalUsers`, `ensurePilotLogin`, `ensurePilotTenant`, `POST /api/demo/ensure-pilot`, `prisma/seed.ts`. Test `blocks demo seed on production-like hosts`. |
| Demo credentials removed from public docs / unusable on staging | **PASS** (partial residual) | README + dealer guide + phase docs scrubbed of plaintext passwords. Staging cannot create demo users without `ALLOW_DEMO_SEED=1`. Residual: passwords still exist in local seed source and internal verify scripts (not public product docs). |
| Communications wallet top-up disabled by default | **PASS** | `isCommunicationsWalletTopupEnabled()` false unless explicit flag; API 403; tests `keeps Razorpay wallet top-up disabled by default` + webhook no-credit. |
| SaaS subscription Razorpay unaffected | **PASS** | Billing modules have no top-up flag coupling; billing suite **23/23**. |

## 2. Migration 023 – permanent event dedupe

| Check | Result |
|---|---|
| Unique scoped to `(account_id, dedupe_key)` | **PASS** — `migrations/023_automation_safety_dedupe.sql` |
| All statuses covered (not only queued/processing/completed) | **PASS** — partial index only excludes null keys |
| Concurrent duplicates → one row | **PASS** — parallel enqueue test |
| Alias triggers share one key | **PASS** (hardened) — `canonicalTriggerKey` + alias test |
| Failed/skipped retry interaction | **PASS** — same-row retry; skipped not retryable; exhausted capped |
| Residual | Null `dedupe_key` via raw SQL still bypasses index; permanent lockout after completed is intentional |

Prisma mirror: `prisma/migrations/20261205190000_automation_safety_dedupe/`.

## 3. Regression results

| Command | Result |
|---|---|
| `npm run test:communications` | **41/41 PASS** |
| `npm run test:billing` | **23/23 PASS** |
| `npx tsc --noEmit` | **PASS** |
| `npm run build` | **PASS** |
| `npm run verify:communications-staging` | **PASS** preflight only — provider credentials incomplete; **no messages sent** |

## 4. Files changed in Phase 13 hardenings

- `src/lib/security/demo-bootstrap.ts` (new)
- `src/lib/communications/staging-controls.ts`
- `src/lib/db.ts`, `src/lib/seed.ts`, `src/lib/demo/pilot-tenant.ts`
- `src/app/api/demo/ensure-pilot/route.ts`
- `src/lib/automations/engine.ts` (canonical triggers)
- `prisma/seed.ts`
- Docs: README, DEALER_DEMO_GUIDE, PHASE1/2/9D, AUTOMATION_ENGINE, IMPLEMENTATION_PROGRESS
- Tests: communications allowlist + automation-safety demo/alias cases
- This report

## 5. Known limitations / pre-merge checklist

- Apply migration **023** on staging/production Postgres before relying on permanent dedupe there.
- For true production customer blasts after go-live: set `COMM_REQUIRE_STAGING_ALLOWLIST=0` **and** configure channel credentials + `COMMUNICATIONS_ENABLED_CHANNELS` deliberately.
- Staging/live MSG91, SES, Meta proofs remain **unverified** (credentials missing).
- Internal scripts under `scripts/verify-*.ts` still hardcode local demo passwords for CI-style local checks — rotate/env-ify before shared staging use.
- Do **not** set `ALLOW_DEMO_SEED=1` on production.

## 6. Verdict

**PASS — ready to merge `feature/communication` into `main` from a security/regression standpoint**, with the understanding that:

- Live provider sending is still **BLOCKED** pending staging host + secrets.
- This phase did **not** merge or deploy.

Owner merge action (manual): create/merge PR when ready; apply migrations; keep wallet top-up off; keep demo seed off in prod.
