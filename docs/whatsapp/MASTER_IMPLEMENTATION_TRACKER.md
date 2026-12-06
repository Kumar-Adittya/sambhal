# Sambhaal WhatsApp Master Implementation Tracker

**Updated:** 2026-12-06  
**Phase 1 closed checkpoint (local):** `896ad48` (hardening) + `2bc3b76` (tracker SHA)  
**Baseline code HEAD (Phase 0 audit):** `3159b59`  
**Phase 0 docs commit:** `2910ab6`  
**Phase 0 tracker SHA note:** `96c91a0` (docs-only follow-up; different commit from `2910ab6`)  
**Commit reconciliation:** `2910ab6` adds the three MASTER docs; `96c91a0` only fills SHA placeholders in this tracker. Neither changed application code.

**Checkpoint policy:** Phase 1 is **closed**. Keep related commits **local** until explicit push authorization. Do **not** deploy without a separate deployment authorization. Phase 2 authorized to implement after Phase 1 close confirmation.

---

## Status legend

| Status | Meaning |
|--------|---------|
| `complete` | Acceptance criteria met |
| `in_progress` | Active work |
| `pending` | Not started |
| `blocked_on_phase0_review` | Waiting for stakeholder Step 2 review |
| `blocked_external` | Waiting on Meta / infra / deploy auth |
| `deferred` | Intentionally later |

---

## Phase board

| Phase | Name | Status | Requirements summary | Files / migrations | Tests | Results | Outstanding | Blockers | Commit SHA |
|-------|------|--------|----------------------|--------------------|-------|---------|-------------|----------|------------|
| 0 | Repository audit & baseline | `complete` | Read-only audit; three MASTER docs; baseline commands | `docs/whatsapp/MASTER_*.md` only | tsc, test:whatsapp, test:communications, lint | See §Baseline (Phase 0) | Build deferred in Phase 0 | None for docs | `2910ab6` |
| — | Baseline stabilization | `complete` | Fix cert/staging test drift; wallet fixture isolation; lint | Tests/lint/docs only — no WA product phases | See §Baseline (post-stabilization) | All listed checks PASS | — | — | `3c25572` |
| 1 | Super Admin Meta platform | `complete` | Meta overview, config, webhook monitor, tenant connections, ops statuses | `migrations/030_*`, `platform-meta.ts`, `/admin/communications/meta*`, admin meta APIs | platform-meta + whatsapp/comms suites | PASS (47 WA / 41 comms) | Deploy not performed | — | `10709b7` |
| 1b | Phase 1 security hardening | `complete` | Durable admin suspension; remove runtime DDL; unify diagnostics; env-first prod precedence; reauth enforcement; soft/hard disconnect | `migrations/031_*`, `platform-meta.ts`, `cloud-api.ts`, staging-readiness, admin/portal UI | hardening + whatsapp/comms/inbox | See §Phase 1 hardening | Phase 1 **closed**; push/deploy NOT authorized | — | `896ad48` |
| 2 | Tenant self-service WhatsApp integration | `complete` | Connect with Meta primary UX; sessionInfo capture; Advanced/Support manual; settings integrations route; lifecycle states | `onboarding-state.ts`, `wa-onboarding-form.tsx`, `/portal/settings/integrations/whatsapp` | onboarding-state + whatsapp suite | See §Phase 2 | **CLOSED (ACCEPT)** | — | `510bd1e` |
| 3 | ES backend security (narrow) | `complete` | **Security milestone only:** Graph verify + discovery; reject spoofed IDs; ES rate limit + feature gate; expires_in; non-clobber save. See §Phase 3. | `embedded-signup.ts`, start/complete routes | embedded-signup.integration + whatsapp suite | See §Phase 3 | Local commit only; push/deploy NOT authorized | B2 closed | `8f66199` |
| 4 | Multi-connection DB | `complete` | Additive connections/phones/credentials/audit/webhook events; backfill; dual-write; legacy readers unchanged | `migrations/032_*`, `multi-connection.ts`, dual-write in cloud-api/platform-meta | multi-connection.integration | See §Phase 4 | Local commit only; push/deploy NOT authorized | B3 schema ready (runtime cutover in Phase 5) | `9a96f00` |
| 4.2.1 | Dual-write reliability follow-up | `complete` | M1 in-TX credential re-read; L1 conrelid FK guard; L2 reconcile logging | `cloud-api.ts`, `033_*` | multi-connection M1 test | See §Phase 4.2.1–9 | Local only; push/deploy NOT authorized | — | `49025e9` |
| 5 | Central gateway | `complete` | Connection/phone/credential resolution for sends + inbound | `gateway.ts`, `cloud-api.ts` send paths | gateway-phase5-9 | See §Phase 4.2.1–9 | Local only; push/deploy NOT authorized | B3 runtime closed | `49025e9` |
| 6 | Template management | `complete` | Sync + paused/disabled statuses + campaign Meta bridge; no fabricated approval | `templates.ts`, migration 034, templates API | gateway-phase5-9 + WA suite | See §Phase 4.2.1–9 | Local only | — | `49025e9` |
| 7 | Campaign template dispatch | `complete` | `sendWhatsAppTemplate` only; quiet hours; no text fallback | `campaign-send.ts` | communications + gateway-phase5-9 | See §Phase 4.2.1–9 | Local only; B1 closed in code | — | `49025e9` |
| 8 | Inbox & Bot Builder | `complete` | Line binding on conversations; bot portal UI; gateway-routed bot replies | `inbound.ts`, `/portal/whatsapp/bot`, webhook | gateway-phase5-9 + inbox | See §Phase 4.2.1–9 | Local only | — | `49025e9` |
| 9 | Webhook & security | `complete` | Event ledger dedup/retry/DLQ; gateway inbound resolve; signature fail-closed | `webhook-events.ts`, webhook route, migration 034 | gateway-phase5-9 | See §Phase 4.2.1–9 | Local only | — | `49025e9` |
| 10 | Billing & pricing | `complete` | Category pricing, wallet refund, reports, Razorpay foundation (top-up flag OFF) | `035_*`, pricing/wallet/billing-reports | phase10-billing + comms | See §Phase 10–14 | Local only; push/deploy NOT AUTHORIZED | Live prices external | _(this release)_ |
| 11 | Admin & tenant UX nav | `complete` | Nav, connections panel, templates page, bot nav, admin pricing UI | portal sidebar, `/whatsapp/*`, admin pricing | Manual + build | See §Phase 10–14 | Local only | — | _(this release)_ |
| 12 | Testing & non-regression | `complete` | Suites + load harness + safe build script | package.json, whatsapp-load-harness | tsc/lint/wa/comms/load | See §Phase 10–14 | Local only | No CI workflow | _(this release)_ |
| 13 | Meta staging & live cert | `complete` (readiness docs) | Staging/Meta/provider checklists; evidence template | `PHASE_13_STAGING_META_READINESS.md` | Docs only | Staging/Meta **NOT VERIFIED** | External credentials | Meta approvals | _(this release)_ |
| 14 | Production rollout | `complete` (prep only) | Go/no-go, migration review, rollback | `PHASE_14_PRODUCTION_ROLLOUT_PREPARATION.md` | Docs only | Production **NOT READY** | Deploy auth | Deploy auth | _(this release)_ |

---

## Baseline results

### Phase 0 (code `3159b59`)

| Command | Exit | Summary |
|---------|------|---------|
| `npx tsc --noEmit` | 0 | PASS |
| `npm run test:whatsapp` | 1 | 42 pass / 1 fail / 43 — cert production vs staging assertion drift |
| `npm run test:communications` | 1 | 37 pass / 4 fail / 41 — nestfind wallet `50000` from voice demo seed |
| `npm run lint` | 1 | 8 errors, 1 warning |
| `npm run build` | — | Deferred in Phase 0 |

### Post-stabilization (reproduced on `main`)

| Command | Exit | Summary |
|---------|------|---------|
| `npx tsc --noEmit` | 0 | PASS |
| `npm run test:whatsapp` | 0 | 43 pass / 0 fail / 43 |
| `npm run test:communications` | 0 | 41 pass / 0 fail / 41 |
| `npm run lint` | 0 | 0 errors, 0 warnings |
| `env -u DATABASE_URL SKIP_DB_MIGRATE=1 npm run build` | 0 | PASS (migrate skipped; no deploy) |
| Inbox functional integration test | 0 | 8 pass / 0 fail |

**Stabilization root causes:** (1) cert test conflated production `qualifies_as_live` with staging isolation — security rule kept: production rows never appear in staging live lists; (2) voice demo seed credits demo wallets — communications suite resets counterparty wallet after seed; (3) lint unused vars / hooks false positive / prefer-const / nav deps.

---

## Open production / product blockers

| ID | Blocker | Type | Notes |
|----|---------|------|-------|
| B1 | Campaign sends text while priced as template | Code | **Closed in Phase 7** (`sendWhatsAppTemplate` only) |
| B2 | ES trusts client WABA/phone IDs | Code/Security | **Closed in Phase 3** (Graph verify/discover) |
| B3 | One connection per tenant schema | Code | **Schema closed in Phase 4**; **runtime gateway closed in Phase 5** |
| B4 | No Super Admin Meta config console | Code | Phase 1 (`10709b7`) — closed; hardening follow-up in Phase 1b |
| B5 | Meta App Review / Tech Provider | External | Phase 13–14 |
| B6 | Temporary tokens vs system user | Ops | Document; Phase 3 metadata |
| B7 | Prisma vs legacy SQL drift | Infra | Phase 4 hygiene |

---

## Non-regression checklist (carry forward)

- [ ] Existing manual Cloud API tenants still connect and send  
- [ ] Existing encrypted tokens remain valid after migrations  
- [ ] Inbox inbound/outbound unchanged for single-connection tenants  
- [ ] Bot auto-reply still tenant-scoped  
- [ ] Webhook signature fail-closed in prod-like env  
- [ ] Consent / opt-out still enforced on campaigns  
- [ ] Demo/mock never reported as Live Certified  
- [ ] No automatic production deploy  

---

## Decision log

| Date | Decision |
|------|----------|
| 2026-12-06 | Phase 0 docs-only; no `src/**` or migration changes |
| 2026-12-06 | Canonical schema path = `migrations/*.sql` until Prisma parity |
| 2026-12-06 | Phases 1–14 blocked on stakeholder review of MASTER plan (Step 2) |
| 2026-12-06 | Deploy only with explicit authorization (Phase 14) |
| 2026-12-06 | Baseline stabilization authorized separately; no Phase 1–14 feature work; no push unless authorized |
| 2026-12-06 | Phase 1 Super Admin Meta Platform Console implemented; Phases 2–14 still blocked; no deploy/push without auth |
| 2026-12-06 | Phase 1 security hardening authorized (High findings only); no push/deploy; Phases 2–14 still NOT AUTHORIZED |
| 2026-12-06 | Production-like Meta config precedence = **env_first** when `NODE_ENV`/`VERCEL_ENV`=production or `COMMUNICATIONS_PROVIDER_MODE=live` or `WHATSAPP_META_CONFIG_PRECEDENCE=env_first`; else **db_first** |
| 2026-12-06 | Phase 1 **closed** after ACCEPT review of `896ad48`/`2bc3b76`. Next logical phase = Phase 2 (Tenant Self-Service). Phase 2+ not started. Commits remain local until push auth. |
| 2026-12-06 | Phase 2 Tenant Self-Service UI authorized and implemented; Phase 3+ still NOT AUTHORIZED; push/deploy still NOT AUTHORIZED |
| 2026-12-06 | Phase 2 **CLOSED (ACCEPT)**. Phase 3 prepared as **narrow backend security milestone** only; implementation NOT AUTHORIZED until explicit go-ahead. Push/deploy still NOT AUTHORIZED. |
| 2026-12-06 | Phase 3 Embedded Signup **security** authorized and implemented (P3-S1–S7). Phase 4–14 still NOT AUTHORIZED. Push/deploy still NOT AUTHORIZED. |
| 2026-12-06 | Phase 3 follow-up maintenance: close review M1/M2 + L1–L3 (discovery error propagation, account rate buckets, Graph display preference, asset_ambiguous, negative tests). No schema change. Phase 4 still NOT AUTHORIZED. Push/deploy still NOT AUTHORIZED. |
| 2026-12-06 | Phase 4 Multi-Connection DB authorized and implemented (additive schema + backfill + dual-write). Readers remain legacy until Phase 5. Phase 5–14 NOT AUTHORIZED. Push/deploy NOT AUTHORIZED. |
| 2026-12-06 | Phase 4.1 consistency hardening: transactional dual-write, status preservation, tenant-bound OAuth FK, orphan backfill repair, recovery docs, structured logging. Phase 5–14 NOT AUTHORIZED. Push/deploy NOT AUTHORIZED. |
| 2026-12-06 | Phase 4.2 dual-write reliability: idempotent 033 FK, fail-closed schema check, concurrency-safe TX retry (no stale legacy rewrite). Phase 5–14 NOT AUTHORIZED. Push/deploy NOT AUTHORIZED. |
| 2026-12-06 | Combined release Phase 4.2.1–9 authorized and implemented (gateway, templates, campaign template dispatch, bot UI/routing, webhook ledger). Phase 10+ NOT AUTHORIZED. Push/deploy/production migrations NOT AUTHORIZED. |
| 2026-12-06 | Combined release Phase 10–14 authorized: billing/pricing/wallet completion, UX nav, QA harness, staging/Meta readiness docs, production rollout prep. Push/deploy/prod migrations/live Meta still NOT AUTHORIZED. |

---

## Phase 2 — Tenant self-service (complete / CLOSED)

| Deliverable | Status |
|-------------|--------|
| Lifecycle states (Not Connected → … → Connected / Error / Reauth / Suspended) | Done — `resolveTenantWaOnboardingState` |
| Connect with Meta primary CTA + sessionInfo capture | Done — `parseEmbeddedSignupSessionMessage` + postMessage listener |
| Manual credentials under Advanced / Support | Done — collapsed when ES available |
| `/portal/settings/integrations/whatsapp` → `/portal/whatsapp` | Done |
| Multi-connection “Add another” placeholder (disabled) | Done |
| No overwrite of existing connection | Preserved (single-connection schema) |

**Phase 2 review:** ACCEPT on `510bd1e` / `ea3cd09`. Carry-forward to Phase 3: B2 client-trusted assets, sessionInfo race, optional UI polish (`CONNECTING` wiring, `last_wa_error` vs WEBHOOK_PENDING).

---

## Phase 3 — Embedded Signup security (complete)

**Status:** Implemented / awaiting ACCEPT review.  
**Goal:** Close **B2** (ES trusts client WABA/phone IDs) with server-side Graph verification. Did **not** expand into multi-connection, campaign, or Meta console work.

### Deliverables (P3-S1–S7)

| ID | Requirement | Status |
|----|-------------|--------|
| P3-S1 | Stop trusting client asset IDs alone | Done — `verifyClaimedWhatsAppAssets` / `resolveVerifiedWhatsAppAssets`; reject `asset_not_authorized` / `asset_mismatch` |
| P3-S2 | Prefer discovery over client claim | Done — `/me/whatsapp_business_accounts` discovery when IDs omitted; claimed IDs Graph-verified |
| P3-S3 | Single-use / expiry + rate limit | Done — existing consume-once TTL; `enforceRateLimit(dealer_api)` on start/complete |
| P3-S4 | Feature gate | Done — `requireFeature(..., "whatsapp_inbox")` on start/complete |
| P3-S5 | Token hygiene / expires_in | Done — `debug_token` + `expires_in` → `token_expires_at`; never return access token |
| P3-S6 | Non-clobber save | Done — `saveWaCloudConfig` merge; ES complete webhook merge-only |
| P3-S7 | Mocked Graph tests | Done — `embedded-signup.integration.test.ts` |

**Primary files:** `src/lib/whatsapp/embedded-signup.ts`, `embedded-signup/start|complete/route.ts`, `__tests__/embedded-signup.integration.test.ts`.

### Explicitly out of scope (deferred — unchanged)

| Item | Why deferred |
|------|----------------|
| Auto `subscribeWabaWebhookApps` / `registerWhatsAppCloudNumber` on every ES complete | Product/ops automation; not required to close B2 trust |
| DB-persisted onboarding state machine | UI already derives lifecycle; schema change unnecessary for security |
| Multi-connection / Phase 4 tables | Separate phase |
| Phase 2 UI polish (`CONNECTING` badge, error vs webhook precedence) | Non-blocking UX; optional follow-up |
| Meta App Review / Tech Provider evidence | External (Phase 13); ops asserts remain non-proof |
| Push / deploy / production env changes | Require separate authorization |

### Test evidence (Phase 3)

| Command | Exit | Summary |
|---------|------|---------|
| `npx tsc --noEmit` | 0 | PASS |
| `npm run lint` | 0 | PASS |
| `npm run test:whatsapp` | 0 | **72 pass / 0 fail / 72** (includes 6 new ES security tests) |

### Authorization gate (post-implement)

```
Phase 3 implementation: COMPLETE (local) — awaiting ACCEPT
Push: NOT AUTHORIZED
Deployment: NOT PERFORMED
Phase 4–14: NOT AUTHORIZED
```

---

## Phase 1 closed checkpoint

### Connection action semantics (do not conflate)

| Action | What it does | Credentials | Outbound | Inbound routing | Clears how |
|--------|--------------|-------------|----------|-----------------|------------|
| **Soft disconnect** | `connection_status=disconnected` | Retained (encrypted) | Disabled until reconnect/test | Still resolves by phone_number_id / WABA if present | Reconnect + successful readiness (not admin unsuspend) |
| **Suspension** (`suspended_by_admin`) | Durable admin block; independent of Graph connectivity | Retained | Live send **rejected** server-side | Inbound still processed where tenant resolves | **Super Admin unsuspend only** (Test connection cannot clear) |
| **Hard purge** | Soft-disconnect + null all tenant WA encrypted secrets + phone/WABA | Deleted (`access_token`, `app_secret`, `webhook_verify_token`, IDs) | Impossible without re-onboarding | Tenant phone/WABA cleared — events will not resolve to this tenant | Re-onboard; if still suspended, unsuspend separately |
| **Reauth required** | `reauth_required_at` set | Retained | Live send **rejected** | Inbound preserved where safe | Save a **new** access token (reauth flow); Test connection cannot clear |

### Ops-asserted Meta statuses (not Meta proof)

Super Admin may set Business Verification / App Review / Access Verification / Tech Provider / production eligibility flags for **operator bookkeeping only**.

- These are **ops-entered**, not Graph-verified.
- **Never** claim Meta Business Verification, App Review completion, Tech Provider, or Access Verification from these flags alone.
- Production eligibility in the hub is **ops-asserted**, not Meta evidence.

### Deployment checklist (carry into any future deploy auth)

Before any environment that runs Phase 1 hardening code against Postgres:

- [ ] Apply `migrations/030_wa_platform_meta_admin.sql` (or Prisma mirror `20261206180000_wa_platform_meta_admin`)
- [ ] Apply **`migrations/031_wa_admin_suspension.sql`** (or Prisma mirror `20261206200000_wa_admin_suspension`) — **mandatory** for durable suspend / admin gates
- [ ] Confirm `npm run migrate` and/or `prisma migrate deploy` completed without error
- [ ] Do **not** push or deploy until explicitly authorized
- [ ] Do **not** treat ops-asserted statuses as Meta Business Verification or Tech Provider approval
- [ ] Preserve soft disconnect vs suspension vs hard purge semantics in runbooks and UI copy

**Push:** NOT AUTHORIZED (commits remain local)  
**Deployment:** NOT PERFORMED  
**Phase 2:** CLOSED · **Phase 3:** implemented · **Phase 4:** implemented (local; awaiting ACCEPT) · **Phase 5–14:** NOT AUTHORIZED  
**Migration note:** apply `migrations/032_wa_multi_connection.sql` + `033_wa_multi_connection_hardening.sql` (Prisma mirrors `20261206210000_*` / `20261206220000_*`) before relying on multi-connection tables in Postgres.

---

## Phase 1 hardening — findings fixed

| Finding | Severity | Resolution |
|---------|----------|------------|
| Tenant Test connection reverses Super Admin suspend | High | Durable `account_wa.suspended_by_admin` (migration 031); test/Graph success cannot clear; live send rejects; Super Admin `unsuspend` only; audited |
| `ensurePlatformMetaTables` runtime DDL on webhook/ES/config | High | DDL removed from `platform-meta.ts`; schema from migrations 030/031; missing schema → controlled `schema_missing` / 503; no webhook DDL |
| Conflicting readiness (env diagnostics vs runtime resolver) | High | Shared `getPlatformMetaRuntimeConfig`; async unified diagnostics with per-field `source`, `db_access`, readiness facets; ops asserts never Meta proof |
| Production DB-over-env shadow risk | Medium (in scope) | Deterministic env_first in production-like runtimes; Super Admin UI shows active source + precedence |
| `reauth_required_at` informational only | Medium (in scope) | Live send blocked; test cannot clear; cleared only by saving new access token |
| Incomplete hard purge / soft disconnect semantics | Medium (in scope) | Soft keeps credentials; hard nulls token+app secret+verify+phone/waba; inbound routing documented in audit |

### Test evidence (Phase 1 hardening)

| Command | Exit | Summary |
|---------|------|---------|
| `npx tsc --noEmit` | 0 | PASS |
| `npm run lint` | 0 | PASS |
| `npm run test:whatsapp` | 0 | **57 pass / 0 fail / 57** (includes 10 new hardening tests + inbox suite) |
| `npm run test:communications` | 0 | **41 pass / 0 fail / 41** |
| Inbox integration (via whatsapp script + standalone) | 0 | **11 pass / 0 fail** (8 functional + 3 scale) |
| `git diff --check` | 0 | PASS |
| `npm run build` | — | Deferred (additive migration only; no deploy; avoid migrate side effects) |

**Migration requirement:** apply `migrations/031_wa_admin_suspension.sql` (Prisma mirror `20261206200000_wa_admin_suspension`) before relying on durable suspend columns in Postgres — retained in §Deployment checklist above.

**Phase 1 status:** CLOSED (ACCEPT on `896ad48` / `2bc3b76`).  
**Phase 2 status:** CLOSED (ACCEPT on `510bd1e` / `ea3cd09`).  
**Phase 3 status:** IMPLEMENTED (local on `8f66199` + follow-up `7112ddc`) — ES security + review findings closed.  
**Phase 4 status:** IMPLEMENTED (`9a96f00`) + **4.1** (`93d60a2`) + **4.2 reliability** (`51dd52f`).  
**Agent stop:** Phase 5–14 NOT AUTHORIZED · Push NOT AUTHORIZED · Deployment NOT PERFORMED.

---

## Phase 4 — Multi-connection DB (complete)

**Status:** Implemented + 4.1 consistency hardening.  
**Goal:** Represent `tenant → connection → phones + credentials` without interrupting legacy 1:1 readers.

| Deliverable | Status |
|-------------|--------|
| `wa_connections` / `wa_phone_numbers` / `wa_connection_credentials` | Done — `migrations/032_wa_multi_connection.sql` |
| Audit + webhook event ledger skeletons | Done — `wa_connection_audit_events`, `wa_webhook_events` |
| OAuth state `connection_id` nullable | Done; **4.1** tenant-bound composite FK (`033`) |
| Idempotent backfill from `account_wa` / `wa_credentials` | Done; **4.1** orphan phone/cred repair |
| Dual-write from `saveWaCloudConfig` + admin actions | Done; **4.1** transactional + status-preserving |
| Legacy UNIQUE(account_id) retained | Done — not dropped |
| Readers / webhook / send unchanged | Done — Phase 5 owns cutover |
| Multi-add UI | Deferred (still disabled) |

### Phase 4.1 hardening

| Finding | Fix |
|---------|-----|
| M1 non-transactional dual-write | `withTransaction` around legacy + dual-write; **4.2** atomic TX retry (no out-of-band stale rewrite) |
| M2 status clobber on save | Routine saves omit `connectionStatus` (preserve existing) |
| M3 oauth cross-tenant `connection_id` | Composite FK in `033`; **4.2** idempotent `pg_constraint` guard |
| M4 webhook ledger | **Deferred to Phase 9** — table is skeleton only (no unique dedup, not wired) |
| M5 missing recovery docs | See §Recovery below |
| L1/L2 orphan backfill | `033` + `ensureWaMultiConnectionBackfill` repairs phones/creds |
| 4.1 M2 schema null dual-write | **4.2** fail-closed throw `wa_multi_connection_schema_missing` |
| 4.1 M3 catch stomps concurrent save | **4.2** catch = full TX retry only; reconcile reads DB truth |

### Recovery / rollback / backfill procedures

**Apply (Postgres):**
1. `migrations/032_wa_multi_connection.sql` (or Prisma `20261206210000_wa_multi_connection`)
2. `migrations/033_wa_multi_connection_hardening.sql` (or Prisma `20261206220000_wa_multi_connection_hardening`)

**Source of truth until Phase 5:** legacy `account_wa` + `wa_credentials` for all readers (webhook, send, inbox).

**Repair drift:** call `ensureWaMultiConnectionBackfill(accountId?)` and/or `reconcileDefaultConnectionFromLegacy(accountId)` — idempotent; safe after partial failure.

**Rollback (additive only):** drop new objects in FK order if abandoning multi-connection before Phase 5 cutover:
1. Clear `whatsapp_oauth_states.connection_id` / drop composite FK
2. `wa_webhook_events`, `wa_connection_audit_events`
3. `wa_connection_credentials`, `wa_phone_numbers`, `wa_connections`
4. Legacy tables remain intact — no data loss for live traffic

**Webhook ledger (Phase 9 — implemented):** `wa_webhook_events` now has unique `provider_event_id` (partial), retry/`dead_letter` statuses, and is written by `/api/webhooks/whatsapp`. Raw secrets are never logged.

### Test evidence (Phase 4 / 4.1)

| Command | Exit | Summary |
|---------|------|---------|
| `npx tsc --noEmit` | 0 | PASS |
| `npm run lint` | 0 | PASS |
| `npm run test:whatsapp` | 0 | **88 pass / 0 fail / 88** (Phase 4–4.2 reliability tests) |

### Test evidence (Phase 4.2.1–9 combined release)

| Command | Exit | Summary |
|---------|------|---------|
| `npx tsc --noEmit` | 0 | PASS |
| `npm run lint` | 0 | PASS |
| `npm run test:whatsapp` | 0 | **97 pass / 0 fail / 97** |
| `npm run test:communications` | 0 | **41 pass / 0 fail / 41** |

**Migrations to apply before relying on new features (not executed in prod by this release):**
1. `030`–`033` (prior)
2. **`034_wa_gateway_templates_webhooks.sql`** (+ Prisma mirror `20261206230000_wa_gateway_templates_webhooks`)

**Rollback/recovery (034 additive):** drop new columns/indexes on campaigns/conversations/templates; truncate or drop new webhook unique index only if abandoning Phase 9 ledger; legacy `account_wa` / `wa_credentials` remain intact.

### Authorization gate (post-implement)

```
Phase 4.2.1–9: COMPLETE (local) — awaiting stakeholder review
Push: NOT AUTHORIZED
Deployment: NOT PERFORMED
Production migrations: NOT EXECUTED
Phase 10–14: COMPLETE (local prep) — see §Phase 10–14
```

### Test evidence (Phase 10–14 combined release)

| Command | Exit | Summary |
|---------|------|---------|
| `npx tsc --noEmit` | 0 | PASS |
| `npm run lint` | 0 | PASS |
| `npm run test:whatsapp` | 0 | **97 pass / 0 fail / 97** |
| `npm run test:communications` | 0 | **47 pass / 0 fail / 47** (includes Phase 10 billing) |
| `npm run test:whatsapp-load` | 0 | 200 webhook + 100 wallet ops measured (mock) |
| `npm run build:safe` | 0 | PASS (`SKIP_DB_MIGRATE=1`) |

**Migrations:** apply through **`035_billing_pricing_wallet_completion.sql`** before relying on refund/category pricing/overrides.

**Phase 13/14 external gates:** Staging/Meta/live provider/production deploy remain **NOT VERIFIED / NOT AUTHORIZED**.
