# Production release checklist

**Do not deploy automatically. Do not mark Live Provider Verified from mocks.**  
Phase 10 staging pilot prep: [`PHASE_10_STAGING_PILOT_REPORT.md`](./PHASE_10_STAGING_PILOT_REPORT.md) · [`PROVIDER_READINESS_MATRIX.md`](./PROVIDER_READINESS_MATRIX.md).

Each messaging channel needs five gates. Providers may advance **independently**.

| Gate | Meaning |
|---|---|
| Development Verified | Unit/integration tests + code review |
| Staging Verified | Host, migration, cron, webhooks, HTTPS, startup validation |
| Live Provider Verified | Authorized single-recipient proof + delivery + wallet reconcile |
| Internal Pilot Verified | One internal dealer; batch=1; monitored |
| Production Approved | Human sign-off for general dealers (not this phase) |

---

## Platform gates

| Item | Dev | Staging | Live | Pilot | Prod |
|---|---|---|---|---|---|
| Migration 022 | ☑ local | ☐ host | — | — | ☐ |
| Empty/`none` channels fail-closed on live | ☑ | ☐ host | — | — | ☐ |
| Allowlist + `COMM_STAGING_MAX_BATCH=1` | ☑ | ☐ | — | ☐ | ☐ |
| Admin-managed credits | ☑ | ☐ | — | ☐ | ☐ |
| Razorpay wallet top-up | Deferred | — | — | — | — |
| Dispatch cron + secrets | ☑ code | ☐ | — | — | ☐ |
| Active pricing per enabled channel | ☐ | ☐ | ☐ | ☐ | ☐ |

---

## Channel gates (independent)

### SMS (MSG91) · Email (SES) · WhatsApp (Meta)

| Gate | SMS | Email | WhatsApp |
|---|---|---|---|
| Development Verified | ☑ | ☑ | ☑ |
| Staging Verified | ☐ BLOCKED | ☐ BLOCKED | ☐ BLOCKED |
| Live Provider Verified | ☐ BLOCKED | ☐ BLOCKED | ☐ BLOCKED |
| Internal Pilot Verified | ☐ BLOCKED | ☐ BLOCKED | ☐ BLOCKED |
| Production Approved | ☐ BLOCKED | ☐ BLOCKED | ☐ BLOCKED |

### Wallet funding

| Gate | Status |
|---|---|
| Admin credit ledger | Development Verified ☑ |
| Razorpay self-serve top-up | **Deferred – future enhancement** |

---

## Pre-production freeze (later)

- [ ] No mock mode on production  
- [ ] Channels explicitly listed (never accidental empty=all — empty is fail-closed on live)  
- [ ] `COMMUNICATIONS_WALLET_TOPUP_ENABLED` off unless finance re-enables  
- [ ] Only `active` pricing  
- [ ] Internal Pilot Verified before general dealer enable  
- [ ] On-call named  

## Explicit non-goals (Phase 10)

- Production deploy  
- General dealer campaign enablement  
- Messaging real customers  
- Fabricating live provider PASS  
- Requiring all three providers before testing one  
