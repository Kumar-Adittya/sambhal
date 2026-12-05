# Production readiness report

Date: 2026-12-05 (updated with staging prep)  
Scope: SMS / Email / WhatsApp communications platform

Statuses: **PASS** | **FAIL** | **BLOCKED**

---

## Summary

| Area | Status | Notes |
|---|---|---|
| Mock billing safety | PASS | Simulated accepts release wallet; no `communication_usage` |
| Delivery / billing states | PASS | Columns + dispatch/WA paths updated |
| Production env validation | PASS (code) | `src/lib/communications/env.ts` + `instrumentation.ts` |
| SES live adapter | PASS (code) / BLOCKED (live) | SDK wired; staging identity proof required |
| MSG91 live + DLT gate | PASS (code) / BLOCKED (live) | Live HTTP + DLT required |
| WA webhook signatures | PASS (code) | Mandatory in production / live; invalid HMAC rejected |
| Pricing lifecycle | PASS (code) | Live requires `active`; sheet in `PRICING_VERIFICATION_SHEET.md` |
| Razorpay wallet top-up | PASS (code) / BLOCKED (live keys) | Test-key staging checklist ready |
| Embedded Signup | PASS (code scaffold) / BLOCKED (Meta) | External App Review / config_id |
| Mock load harness | PASS | 1,000 simulated; wallet debit 0 |
| Staging prep docs/tools | PASS | See staging section below |
| Live provider proof | BLOCKED | Needs human-authorized staging runs |
| Production deploy | BLOCKED | Not deployed; use release checklist |

Development test evidence (not live verification):

- `npm run test:communications` → 16/16  
- `npm run test:communications-load` → 1,000 simulated, 0 wallet debit  
- Typecheck clean  

---

## Staging preparation (this pass)

| Artifact | Purpose |
|---|---|
| [`STAGING_VERIFICATION.md`](./STAGING_VERIFICATION.md) | Channel/Razorpay/pricing checklists + allowlist rules |
| [`PRODUCTION_RELEASE_CHECKLIST.md`](./PRODUCTION_RELEASE_CHECKLIST.md) | Dev → Staging → Live → Prod Approved gates |
| [`EXTERNAL_DEPENDENCIES.md`](./EXTERNAL_DEPENDENCIES.md) | Human/account approvals still required |
| [`PRICING_VERIFICATION_SHEET.md`](./PRICING_VERIFICATION_SHEET.md) | Finance verification before `active` |
| [`.env.staging.example`](../../.env.staging.example) | Staging env template (placeholders only) |
| `npm run verify:communications-staging` | Preflight: env presence, WA signature unit check, provider health |
| `staging-controls.ts` | Optional recipient allowlist + max batch on dispatch |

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

---

## Remaining external dependencies

Full list: [`EXTERNAL_DEPENDENCIES.md`](./EXTERNAL_DEPENDENCIES.md).

Highlights: AWS SES identity, MSG91 DLT template, Meta Embedded Signup / App Review, Razorpay test then live keys, activate pricing, staging secret store, allowlisted recipients only.

---

## Deployment prerequisites (do not auto-enable)

1. Apply migration 022  
2. Complete staging checklists with authorized test recipients only  
3. Sign Live Provider Verified per channel  
4. Activate verified pricing  
5. Production Approved on [`PRODUCTION_RELEASE_CHECKLIST.md`](./PRODUCTION_RELEASE_CHECKLIST.md)  
6. Only then enable dealer live campaigns  

**Mock/load harness results do not satisfy Live Provider Verified.**
