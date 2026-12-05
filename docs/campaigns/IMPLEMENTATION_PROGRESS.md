# Implementation progress

Updated: 2026-12-05 (Phase 14: merged to main `23cb21f`; staging deploy PASS WITH BLOCKERS — host/DB missing).

Status words: Not started, In progress, Blocked, Implemented, Tested, Verified, Complete.

| Phase | Deliverable | Priority | Status | Notes |
|---|---|---|---|---|
| 0 | Architecture audit | Critical | Complete | Plus `PRODUCTION_BLOCKER_AUDIT.md` revalidation |
| 1 | Database and backend | Critical | Complete | Migration 021 + 022 hardening; rollback doc |
| 2 | Contacts and audience | Critical | Complete | Segment select on campaign create |
| 3 | Campaign dashboard | Critical | Complete | Communications hub; attribution product removed |
| 4 | SMS | High | Development verified | Live MSG91 BLOCKED pending DLT/credentials proof |
| 5 | Email | High | Development verified | SES SDK wired; live identity BLOCKED |
| 6 | WhatsApp Meta | High | Development verified | Embedded Signup scaffold; Meta App Review BLOCKED |
| 7 | Queue and scheduler | Critical | Complete | SQL batches + dispatch secret + kill switches |
| 8 | Wallet and billing | Critical | Tested | Admin-managed credits; Razorpay top-up deferred; SaaS Razorpay preserved |
| 9 | Analytics | Medium | Tested | Overview + CSV |
| 10 | Compliance and security | Critical | Tested | Prod WA signatures; allowlist/batch; env startup gate |
| 11 | Marketing automation | Medium | Complete | Journey planners + consent gates + lead triggers; no visual builder ([`PHASE_11_MARKETING_AUTOMATION.md`](./PHASE_11_MARKETING_AUTOMATION.md)) |
| 12 | Automation safety review | Critical | Complete | Tenant/consent/idempotency/preview/retry hardenings — [`PHASE_12_AUTOMATION_SAFETY_REPORT.md`](./PHASE_12_AUTOMATION_SAFETY_REPORT.md) |
| 13 | Final merge readiness | Critical | Complete | Allowlist fail-closed, demo seed gated, migration 023 reviewed — [`PHASE_13_MERGE_READINESS_REPORT.md`](./PHASE_13_MERGE_READINESS_REPORT.md) |
| 14 | Merge + staging deploy readiness | Critical | Complete | Merged to `main` (`23cb21f`); staging infra BLOCKED — [`PHASE_14_STAGING_DEPLOYMENT_REPORT.md`](./PHASE_14_STAGING_DEPLOYMENT_REPORT.md) |
| 12b | QA and production readiness | Critical | Blocked | Local QA PASS; staging host/credentials MISSING — see owner handoff |

## Channel verification

| Channel | Development | Staging execution | Live provider |
|---|---|---|---|
| SMS | Verified (mock + DLT gate) | Code controls PASS | Blocked |
| Email | Verified (SES client code) | Code controls PASS | Blocked |
| WhatsApp | Verified (Cloud API + non-billable demo) | Code controls PASS | Blocked (Embedded Signup / dealer WABA proof) |

## Critical remaining (external)

- Staging host secrets + migration 022 apply on staging DB
- Authorized MSG91 live send + DLR
- SES verified identity + bounce/complaint proof
- Meta Embedded Signup config / App Review
- Promote `provider_pricing` rows to `active`
- Razorpay test then live wallet webhook registration
- Production deploy (not in this workstream)

## Evidence

- [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md)
- [`PRODUCTION_READINESS_REPORT.md`](./PRODUCTION_READINESS_REPORT.md)
- Mock load 10k: `npm run test:communications-load:10k`
- Tests: `npm run test:communications` (41/41); billing 23/23
- Automation safety: [`PHASE_12_AUTOMATION_SAFETY_REPORT.md`](./PHASE_12_AUTOMATION_SAFETY_REPORT.md)
- Merge readiness: [`PHASE_13_MERGE_READINESS_REPORT.md`](./PHASE_13_MERGE_READINESS_REPORT.md)
