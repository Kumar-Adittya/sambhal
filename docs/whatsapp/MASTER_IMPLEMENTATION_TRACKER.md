# Sambhaal WhatsApp Master Implementation Tracker

**Updated:** 2026-12-06  
**Baseline code HEAD (pre-Phase-0-docs):** `3159b59`  
**Phase 0 docs commit:** _(filled after docs commit)_  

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
| 0 | Repository audit & baseline | `complete` | Read-only audit; three MASTER docs; baseline commands | `docs/whatsapp/MASTER_*.md` only | tsc, test:whatsapp, test:communications, lint | See §Baseline | Build deferred | None for docs | _(docs commit)_ |
| 1 | Super Admin Meta platform | `blocked_on_phase0_review` | Meta overview, config, webhook monitor, tenant connections | Admin routes + readiness APIs | Admin health / no secret leak | — | — | Phase 0 review | — |
| 2 | Tenant self-service UI | `blocked_on_phase0_review` | Connect with Meta UX states; settings route; advanced manual | Portal whatsapp/settings | UI/API smoke | — | — | Phase 0 review | — |
| 3 | Embedded Signup backend | `blocked_on_phase0_review` | State security; asset discovery; subscribe/register; lifecycle | `embedded-signup.ts`, complete/start routes | New ES tests | — | Client asset trust | Meta ES config / App Review (`blocked_external` for prod enable) | — |
| 4 | Multi-connection DB | `blocked_on_phase0_review` | Additive connections/phones/credentials/audit/webhook events | `migrations/03x_*.sql` | Backfill + constraint tests | — | — | Phase 0 review | — |
| 5 | Central gateway | `blocked_on_phase0_review` | Connection/phone resolution for all sends | `cloud-api.ts` + call sites | Isolation tests | — | — | Phase 4 preferred | — |
| 6 | Template management | `blocked_on_phase0_review` | Sync + campaign bridge + statuses | `templates.ts`, campaigns | Template plan tests | — | — | — | — |
| 7 | Campaign template dispatch | `blocked_on_phase0_review` | `sendWhatsAppTemplate` for campaigns; no text fallback | `campaign-send.ts` | Communications + WA | — | Meta policy gap today | — | — |
| 8 | Inbox & Bot Builder | `blocked_on_phase0_review` | Line routing; bot portal UI | inbox + bot UI | Inbox functional | — | No bot UI today | — | — |
| 9 | Webhook & security | `blocked_on_phase0_review` | Event ledger; inbox feature gate; fail-closed | webhook route | Signature / isolation | — | — | — | — |
| 10 | Billing & pricing | `blocked_on_phase0_review` | Accurate template category; wallet rules | wallet / pricing / campaign-send | Wallet tests (fix baseline flakes) | — | Wallet test failures | — | — |
| 11 | Admin & tenant UX nav | `blocked_on_phase0_review` | Full nav surfaces | layouts/nav | Manual QA | — | — | — | — |
| 12 | Testing & non-regression | `blocked_on_phase0_review` | Full suites green without weakening | `__tests__/**` | All listed scripts | — | Known failures §Baseline | — | — |
| 13 | Meta staging & live cert | `blocked_external` | Real evidence classes 1–7 | docs + evidence table | Live/staging only | Partial historical evidence in `META_LIVE_*` | Tech Provider / App Review | Meta approvals | — |
| 14 | Production rollout | `blocked_external` | Flagged rollout + rollback | flags + runbook | Prod verify | — | Explicit deploy authorization required | Deploy auth | — |

---

## Baseline results (Phase 0)

Recorded against code `3159b59` on 2026-12-06.

| Command | Exit | Summary |
|---------|------|---------|
| `npx tsc --noEmit` | 0 | PASS |
| `npm run test:whatsapp` | 1 | 42 pass / 1 fail / 43 tests — fail: `production environment evidence never qualifies for staging live` (`certification-evidence.integration.test.ts`) |
| `npm run test:communications` | 1 | 37 pass / 4 fail / 41 tests — wallet suite balance assertions (`50000 !== 0`) on immutability, consent isolation, insufficient funds, duplicate admin adjustments |
| `npm run lint` | 1 | 8 errors, 1 warning — unused vars (inbox queries, WA/voice staging), `db.ts` hooks false positives, seed `prefer-const` |
| `npm run build` | — | **Deferred** (Phase 0); run before Phase 1 implementation |
| CI workflows | — | No `.github/workflows` present |

**Known failures (do not weaken):**

1. Certification evidence: production environment row incorrectly qualifying for staging live.  
2. Communications wallet tests: unexpected non-zero balances (likely cross-test wallet seed / isolation).  
3. Lint debt in listed files.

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
| B7 | Baseline test failures | Code | Phase 12 |
| B8 | Prisma vs legacy SQL drift | Infra | Phase 4 hygiene |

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

---

## Next action (human Step 2)

1. Review [MASTER_ARCHITECTURE_AUDIT.md](./MASTER_ARCHITECTURE_AUDIT.md)  
2. Confirm [MASTER_IMPLEMENTATION_PLAN.md](./MASTER_IMPLEMENTATION_PLAN.md) file/risk map  
3. Authorize Phase 1 (and optionally early Phase 7 campaign template fix)  
4. Do **not** start multi-phase implementation without that confirmation  

**Agent stop condition:** Phase 0 complete; awaiting review before Phase 1+ code.
