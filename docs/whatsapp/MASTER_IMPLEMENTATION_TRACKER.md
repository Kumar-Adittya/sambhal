# Sambhaal WhatsApp Master Implementation Tracker

**Updated:** 2026-12-06  
**Baseline code HEAD (Phase 0 audit):** `3159b59`  
**Phase 0 docs commit:** `2910ab6`  
**Phase 0 tracker SHA note:** `96c91a0` (docs-only follow-up; different commit from `2910ab6`)  
**Commit reconciliation:** `2910ab6` adds the three MASTER docs; `96c91a0` only fills SHA placeholders in this tracker. Neither changed application code.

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
| 1 | Super Admin Meta platform | `complete` | Meta overview, config, webhook monitor, tenant connections, ops statuses | `migrations/030_*`, `platform-meta.ts`, `/admin/communications/meta*`, admin meta APIs | platform-meta + whatsapp/comms suites | PASS (47 WA / 41 comms) | Deploy not performed | — | see Phase 1 commit |
| 2 | Tenant self-service UI | `blocked_on_phase0_review` | Connect with Meta UX states; settings route; advanced manual | Portal whatsapp/settings | UI/API smoke | — | — | Phase 0 review | — |
| 3 | Embedded Signup backend | `blocked_on_phase0_review` | State security; asset discovery; subscribe/register; lifecycle | `embedded-signup.ts`, complete/start routes | New ES tests | — | Client asset trust | Meta ES config / App Review (`blocked_external` for prod enable) | — |
| 4 | Multi-connection DB | `blocked_on_phase0_review` | Additive connections/phones/credentials/audit/webhook events | `migrations/03x_*.sql` | Backfill + constraint tests | — | — | Phase 0 review | — |
| 5 | Central gateway | `blocked_on_phase0_review` | Connection/phone resolution for all sends | `cloud-api.ts` + call sites | Isolation tests | — | — | Phase 4 preferred | — |
| 6 | Template management | `blocked_on_phase0_review` | Sync + campaign bridge + statuses | `templates.ts`, campaigns | Template plan tests | — | — | — | — |
| 7 | Campaign template dispatch | `blocked_on_phase0_review` | `sendWhatsAppTemplate` for campaigns; no text fallback | `campaign-send.ts` | Communications + WA | — | Meta policy gap today | — | — |
| 8 | Inbox & Bot Builder | `blocked_on_phase0_review` | Line routing; bot portal UI | inbox + bot UI | Inbox functional | — | No bot UI today | — | — |
| 9 | Webhook & security | `blocked_on_phase0_review` | Event ledger; inbox feature gate; fail-closed | webhook route | Signature / isolation | — | — | — | — |
| 10 | Billing & pricing | `blocked_on_phase0_review` | Accurate template category; wallet rules | wallet / pricing / campaign-send | Wallet tests | — | — | — | — |
| 11 | Admin & tenant UX nav | `blocked_on_phase0_review` | Full nav surfaces | layouts/nav | Manual QA | — | — | — | — |
| 12 | Testing & non-regression | `blocked_on_phase0_review` | Full suites green without weakening | `__tests__/**` | All listed scripts | — | — | — | — |
| 13 | Meta staging & live cert | `blocked_external` | Real evidence classes 1–7 | docs + evidence table | Live/staging only | Partial historical evidence in `META_LIVE_*` | Tech Provider / App Review | Meta approvals | — |
| 14 | Production rollout | `blocked_external` | Flagged rollout + rollback | flags + runbook | Prod verify | — | Explicit deploy authorization required | Deploy auth | — |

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
| B1 | Campaign sends text while priced as template | Code | Phase 7 |
| B2 | ES trusts client WABA/phone IDs | Code/Security | Phase 3 |
| B3 | One connection per tenant schema | Code | Phase 4–5 |
| B4 | No Super Admin Meta config console | Code | Phase 1 |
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

---

## Next action (human Step 2)

1. Review [MASTER_ARCHITECTURE_AUDIT.md](./MASTER_ARCHITECTURE_AUDIT.md)  
2. Confirm [MASTER_IMPLEMENTATION_PLAN.md](./MASTER_IMPLEMENTATION_PLAN.md) file/risk map  
3. Authorize Phase 1 (and optionally early Phase 7 campaign template fix)  
4. Do **not** start multi-phase implementation without that confirmation  

**Agent stop condition:** Baseline stabilization complete; awaiting review before Phase 1+ product code.
