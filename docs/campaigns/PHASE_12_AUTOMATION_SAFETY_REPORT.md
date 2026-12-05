# Phase 12 – Marketing automation safety & integration review

Date: 2026-12-05  
Branch: `feature/communication`  
Base: Phase 11 foundation (`94efdb9`)  
Verdict: **PASS** (code + automated tests). Staging/live provider sends remain **unverified** (no fabricated proof).

## Objective

Audit and harden the Phase 11 journey foundation before merge: tenant isolation, consent/suppression, event idempotency, read-only preview, and execution lifecycle. No visual builder, no unrestricted live sending, no deploy, no merge.

## Architecture (actual)

```text
Lead create / fire trigger
  → assertLeadOwnedByAccount
  → fireAutomationTrigger (account-scoped rules)
  → enqueueAutomationJob (event: dedupe key, unique per account)
  → processAutomationJobs (SKIP LOCKED, no Redis/BullMQ)
  → planCommunicationJourney (advisory skip)
  → assertChannelSendAllowed (consent + suppression + WA opt-out)
  → WhatsApp demo/Cloud path only (SMS/email automation send deferred)

POST /api/communications/journey-preview
  → dealer session + optional tenant-scoped lead_id
  → planCommunicationJourney only
  → side_effects/dispatched/wallet_touched = false
```

## Audit findings and fixes

| Area | Finding | Fix |
|---|---|---|
| Tenant | `enqueue`/`fire` accepted foreign `leadId` | `assertLeadOwnedByAccount` before insert; execute fails `lead_not_found` if job references foreign lead |
| Consent | SMS/email gated; WA gated; no suppression on automation path | Shared `assertChannelSendAllowed` + pre-send re-check |
| Suppression | Campaign dispatch only | `isAddressSuppressed` / `isWhatsAppOptedOut` shared helpers |
| Idempotency | Unique index excluded `failed`/`skipped` → re-fire duplicates | Migration 023: permanent unique `(account_id, dedupe_key)`; stable `event:` keys |
| Preview | Pure planner but no lead ownership path / flags | Optional `lead_id` 404 on cross-tenant; explicit no-side-effect flags |
| Lifecycle | Retry allowed on skipped / exhausted attempts | Skip not retryable; `max_attempts_exhausted`; retry history in `result_meta` |
| SMS/email auto-send | Generic “success” without provider | Explicit `skipped` deferred to campaign dispatch (no silent fake success) |

## Files changed

| File | Role |
|---|---|
| `src/lib/communications/suppression.ts` | Shared suppression / WA opt-out |
| `src/lib/communications/send-guards.ts` | Ownership, send gate, event dedupe key |
| `src/lib/automations/engine.ts` | Tenant, consent, idempotency, retry caps |
| `src/lib/communications/dispatch.ts` | Uses shared suppression helper |
| `src/app/api/communications/journey-preview/route.ts` | Tenant lead preview + safety flags |
| `migrations/023_automation_safety_dedupe.sql` | Permanent dedupe unique index |
| `prisma/migrations/20261205190000_automation_safety_dedupe/` | Prisma mirror |
| `src/lib/communications/__tests__/automation-safety.test.ts` | Phase 12 regression suite |
| `docs/campaigns/PHASE_11_MARKETING_AUTOMATION.md` | Safety cross-links |
| `docs/campaigns/IMPLEMENTATION_PROGRESS.md` | Progress note |
| `docs/campaigns/PHASE_12_AUTOMATION_SAFETY_REPORT.md` | This report |

## Test results

| Command | Result |
|---|---|
| `npm run test:communications` | **39/39 PASS** (includes 8 Phase 12 safety cases) |
| `npm run test:billing` | **23/23 PASS** |
| `npx tsc --noEmit` | **PASS** |
| `npm run build` | **PASS** (compile + static generation) |
| `npm run verify:communications-staging` | **PASS** preflight only — no messages sent; provider credentials incomplete / allowlist unset |

### Phase 12 cases covered

- Cross-tenant lead ownership rejection (enqueue + fire)
- Concurrent duplicate `lead_created` → single job
- Re-enqueue after `skipped` → duplicate (no second row)
- Suppression blocks WhatsApp send gate
- Missing SMS/email consent blocks gate
- Journey plan preview does not change wallet balance, ledger count, jobs, or campaign messages
- Consent-skipped jobs not retryable; exhausted attempts blocked; successful retry preserves history
- Rogue cross-tenant `lead_id` on a job → `failed` / `lead_not_found`

## Known limitations

- No visual journey builder (intentional).
- Automation WhatsApp still uses demo/Cloud path; campaign wallet reservation is separate.
- SMS/email **automation** customer sends remain deferred to campaign dispatch (consent still enforced).
- Staging host secrets, MSG91/SES/Meta live proofs, and production deploy are **out of scope** and unverified here.
- Permanent dedupe means the same logical event key will not create a second execution; intentional re-runs require a new key or a future product “reopen” action (not added).

## Items requiring staging / live-provider verification

- Apply migration 023 on staging/production Postgres.
- End-to-end lead create → job → demo WA on a staging host with dealer session.
- Live MSG91 / SES / Meta sends with allowlist (not claimed here).
- Confirm suppression list and consent preferences under multi-tenant staging data.

## Restrictions honored

- No deploy, no merge, no live customer blasts, no subscription/wallet accounting changes, no Redis/BullMQ, no fabricated live verification.

## Verdict

**PASS** — Phase 11 foundation is hardened for tenant isolation, consent/suppression, idempotency, preview safety, and retry lifecycle with automated evidence.  
**BLOCKED for live/staging provider proof** — external credentials and staging host still required before any production send claims.
