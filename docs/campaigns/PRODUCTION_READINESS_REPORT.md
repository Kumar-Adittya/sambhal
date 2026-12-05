# Production readiness report

Date: 2026-12-05 (updated after staging execution)  
Scope: SMS / Email / WhatsApp communications platform  
Authoritative staging execution: [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md)

Statuses: **PASS** | **FAIL** | **BLOCKED**

---

## Summary

| Area | Status | Notes |
|---|---|---|
| Mock billing safety | PASS | Simulated accepts release wallet; no `communication_usage`; 10k load wallet unchanged |
| Delivery / billing states | PASS | Columns + dispatch/WA paths updated |
| Production env validation | PASS (code) | `src/lib/communications/env.ts` + `instrumentation.ts` |
| SES live adapter | PASS (code) / BLOCKED (live) | SDK wired; staging identity proof required |
| MSG91 live + DLT gate | PASS (code) / BLOCKED (live) | Live HTTP + DLT required |
| WA webhook signatures | PASS (code) | Mandatory in production / live; invalid HMAC rejected |
| Pricing lifecycle | PASS (code) | Live requires `active`; sheet in `PRICING_VERIFICATION_SHEET.md` |
| Razorpay wallet top-up | PASS (code) / BLOCKED (live keys) | Test-key staging checklist ready |
| Embedded Signup | PASS (code scaffold) / BLOCKED (Meta) | External App Review / config_id |
| Mock load harness | PASS | **10,000** simulated; wallet debit 0 |
| Staging prep docs/tools | PASS | Preflight + allowlist/batch + kill switches |
| Staging execution (code/local) | PASS | See staging execution report |
| Staging host + secrets | BLOCKED | No staging secret store in this run |
| Live provider proof | BLOCKED | Needs human-authorized staging runs |
| Production deploy | BLOCKED | Not deployed; use release checklist |

Development / staging-execution evidence (not live verification):

- `npm run test:communications` → **21/21**  
- `LOAD_RECIPIENTS=10000` mock load → 10,000 simulated, 0 wallet debit  
- `npm run verify:communications-staging` → PASS (helpers); provider secrets absent locally  
- Typecheck assumed clean from prior baseline; no campaign UI rebuild  

---

## Staging preparation & execution artifacts

| Artifact | Purpose |
|---|---|
| [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md) | PASS/FAIL/BLOCKED evidence for this milestone |
| [`STAGING_VERIFICATION.md`](./STAGING_VERIFICATION.md) | Channel/Razorpay/pricing checklists + allowlist rules |
| [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md) | Authorized single-recipient proof steps |
| [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md) | Apply + soft/hard recovery |
| [`PRODUCTION_RELEASE_CHECKLIST.md`](./PRODUCTION_RELEASE_CHECKLIST.md) | Dev → Staging → Live → Prod Approved gates |
| [`EXTERNAL_DEPENDENCIES.md`](./EXTERNAL_DEPENDENCIES.md) | Human/account approvals still required |
| [`PRICING_VERIFICATION_SHEET.md`](./PRICING_VERIFICATION_SHEET.md) | Finance verification before `active` |
| [`.env.staging.example`](../../.env.staging.example) | Staging env template (placeholders only) |
| `npm run verify:communications-staging` | Preflight: env, signatures, kill switch, allowlist helpers |
| `staging-controls.ts` | Recipient allowlist + max batch on SMS/email/WA dispatch |

---

## Original blockers → fixes

1. **SES stub** → `SendEmailCommand`; live identity BLOCKED.  
2. **MSG91 silent mock + billing** → Live hard-fail missing creds; mock never bills.  
3. **MSG91 DLR** → Shared-secret webhook + common DLR fields.  
4. **WA Embedded Signup** → Scaffold APIs; Meta external.  
5. **WA unsigned webhooks** → Required in production/live.  
6. **Placeholder pricing** → `draft` until activated.  
7. **Razorpay wallet** → Top-up API + UI; staging test keys first.  
8. **Mock wallet debit** → Fixed for SMS/email/WhatsApp.  
9. **Channel kill switch env-only** → Now enforced on dispatch + WA queue (`channel_disabled`).  

---

## Remaining external dependencies

Full list: [`EXTERNAL_DEPENDENCIES.md`](./EXTERNAL_DEPENDENCIES.md).

Highlights: AWS SES identity, MSG91 DLT template, Meta Embedded Signup / App Review, Razorpay test then live keys, activate pricing, staging secret store, allowlisted recipients only.

---

## Deployment prerequisites (do not auto-enable)

1. Apply migration 022 (with backup + recovery plan)  
2. Complete staging checklists with authorized test recipients only  
3. Sign Live Provider Verified per channel  
4. Activate verified pricing  
5. Production Approved on [`PRODUCTION_RELEASE_CHECKLIST.md`](./PRODUCTION_RELEASE_CHECKLIST.md)  
6. Only then enable dealer live campaigns  

**Mock/load harness results do not satisfy Live Provider Verified.**
