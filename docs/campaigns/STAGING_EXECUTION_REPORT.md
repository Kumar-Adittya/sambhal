# Staging execution report

Date: 2026-12-05  
Baseline: [`PRODUCTION_READINESS_REPORT.md`](./PRODUCTION_READINESS_REPORT.md)  
Scope: STAGING EXECUTION AND LIVE PROVIDER VERIFICATION  
Statuses: **PASS** | **FAIL** | **BLOCKED**

**Rules honored:** no promotional sends; no production deploy; no fabricated live provider evidence; Live Provider Verified only after authorized real sends + delivery + billing reconciliation.

---

## Executive summary

| Outcome | Count |
|---|---|
| PASS (code / local simulated evidence) | 12 |
| BLOCKED (needs staging host, secrets, or human provider accounts) | 8 |
| FAIL | 0 |

Independent channel kill switches were **not** enforced on dispatch at the start of this milestone (env helper existed for credential validation only). That gap was fixed and re-verified under tests. All other campaign CRM/listing/microsite paths were left intact.

---

## Task results

| # | Task | Status | Evidence |
|---|---|---|---|
| 1 | Inspect staging prep docs/scripts | **PASS** | Artifacts present: `STAGING_VERIFICATION.md`, `PRODUCTION_RELEASE_CHECKLIST.md`, `EXTERNAL_DEPENDENCIES.md`, `PRICING_VERIFICATION_SHEET.md`, `.env.staging.example`, `scripts/verify-communications-staging.ts`, `scripts/communications-load-sim.ts`, `staging-controls.ts` |
| 2 | Migration 022 + rollback/recovery | **PASS** (strategy) / **BLOCKED** (staging apply) | SQL reviewed additive/`IF NOT EXISTS`. Recovery documented in [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md). Staging/prod apply not executed here (no staging `DATABASE_URL`) |
| 3 | Staging environment configuration | **BLOCKED** | Local preflight: `COMMUNICATIONS_PROVIDER_MODE=unset`; provider secrets MISSING. `.env.staging.example` is complete as a template. Host secret store not available to this agent |
| 4 | Recipient allowlist enforcement | **PASS** | Unit test `enforces staging allowlist and max batch`; preflight `staging_allowlist_logic_ok: true`; WA dispatch also calls `stagingRecipientBlocked` |
| 5 | Maximum batch limits | **PASS** | `stagingMaxBatch` caps to env/`50`; dispatch + WA queue use it; test forces `COMM_STAGING_MAX_BATCH=1` → `processed: 1` |
| 6 | Dispatch authentication | **PASS** (code) / **BLOCKED** (staging cron) | `/api/webhooks/communications-dispatch` rejects missing/invalid `x-sambhal-webhook-secret` via `webhookSecretMatches`. Secret compare unit-tested. Live cron hit against staging host not run |
| 7 | WA / MSG91 / SES webhook security | **PASS** (code) / **BLOCKED** (live callbacks) | Meta HMAC valid/invalid cases; MSG91/SES shared-secret 401 paths in routes; SES SNS cert host check. No authorized live webhook traffic in this run |
| 8 | Wallet reserve / settle / duplicate events | **PASS** | Integration tests: reserve+release for simulated; duplicate `external_event_id` → `duplicate: true`; insufficient wallet leaves audience queued |
| 9 | Independent channel kill switches | **PASS** | `channelEnabled` now gates SMS/email dispatch and WhatsApp queue (`channel_disabled`). Test + preflight OK |
| 10 | Live provider proof procedures (SES/MSG91/Meta) | **PASS** (procedures) / **BLOCKED** (execution) | [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md). No authorized real sends performed |
| 11 | Razorpay test-payment verification | **BLOCKED** | Code path present (`wallet-topup`); test keys not configured in this environment; no Checkout performed |
| 12 | 10,000-recipient simulated load test | **PASS** | See load evidence below (mock only) |
| 13 | Worker interrupt / duplicate webhooks / cancel / DB failure | **PASS** | Reclaim stale `calling` → `reconcile`; duplicate events; cancelled+paused deferred; `withTransaction` rollback leaves no wallet row |
| 14 | Simulated messages never debit real wallet | **PASS** | Unit: balance unchanged on mock accept; load: `wallet_balance_paise: 50000000` after 10k simulated (`billing_state=not_billable`) |
| 15 | Update release documentation | **PASS** | This report + updates to readiness / checklist / staging guide / progress / testing report |

---

## Command evidence (this run)

### Unit / integration

```text
npm run test:communications
# tests 21
# pass 21
# fail 0
```

Covers: Meta signatures, mock no-debit, duplicate events, reclaim, pause/cancel, kill switches, allowlist/batch, dispatch secret compare, DB transaction rollback.

### Staging preflight (no messages sent)

```text
npm run verify:communications-staging
→ PASS: staging preflight completed (no messages sent)
→ channel_kill_switch_ok: true
→ staging_allowlist_logic_ok: true
→ dispatch_secret_compare_ok: true
→ webhook_signature_valid_case: true
→ webhook_signature_invalid_rejected: true
→ msg91_health / ses_health / razorpay_key: incomplete (expected without staging secrets)
```

### 10k simulated load (mock providers only)

```text
env -u DATABASE_URL COMMUNICATIONS_PROVIDER_MODE=mock LOAD_RECIPIENTS=10000 LOAD_BATCH=50 \
  npx tsx scripts/communications-load-sim.ts
```

| Metric | Value |
|---|---|
| recipients | 10000 |
| accepted | 10000 |
| skipped / failed | 0 / 0 |
| simulated_not_billable | 10000 |
| wallet_balance_paise | 50000000 (unchanged vs load credit) |
| audience_prep_ms | ~1047 |
| dispatch_ms | ~98194 |
| loops | 201 |

**This does not satisfy Live Provider Verified.**

---

## Live provider gates (unchanged — not verified live)

| Channel | Development | Staging host proof | Live Provider Verified | Production Approved |
|---|---|---|---|---|
| MSG91 SMS | PASS (code+tests) | **BLOCKED** | **BLOCKED** | **BLOCKED** |
| SES Email | PASS (code+tests) | **BLOCKED** | **BLOCKED** | **BLOCKED** |
| Meta WhatsApp | PASS (code+tests) | **BLOCKED** | **BLOCKED** | **BLOCKED** |
| Razorpay top-up | PASS (code) | **BLOCKED** (needs `rzp_test_`) | **BLOCKED** | **BLOCKED** |

Blockers listed in [`EXTERNAL_DEPENDENCIES.md`](./EXTERNAL_DEPENDENCIES.md).

---

## Code changes in this milestone (safety only)

- Enforce `COMMUNICATIONS_ENABLED_CHANNELS` on SMS/email dispatch and WhatsApp queue.
- Apply staging allowlist + max batch to WhatsApp campaign send (parity with SMS/email).
- Expand communications tests for cancel, kill switch, allowlist/batch, secret compare, DB rollback.
- Expand staging preflight checks for kill switch / allowlist / dispatch secret helpers.
- Docs: migration recovery, live proof procedures, this execution report.

No campaign create/UI rebuild; CRM, listings, and microsite flows untouched.

---

## Next human actions to clear BLOCKED items

1. Provision staging host + secret store from `.env.staging.example`.
2. Apply migration 022 on staging DB; record backup id per [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md).
3. Set allowlists + `COMM_STAGING_MAX_BATCH=1` (or ≤5).
4. Run `npm run verify:communications-staging` on the staging host with live mode secrets until `env_ok: true`.
5. Execute [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md) per channel with authorized internal recipients only.
6. Sign gates on [`PRODUCTION_RELEASE_CHECKLIST.md`](./PRODUCTION_RELEASE_CHECKLIST.md) only after delivery + billing reconciliation evidence exists.
7. Do **not** enable production dealer campaigns until Production Approved.
