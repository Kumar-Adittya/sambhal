# Production release checklist

**Do not deploy automatically. Do not mark Live Provider Verified from mocks.**

Each integration needs four gates:

| Gate | Meaning |
|---|---|
| Development Verified | Unit/integration tests + code review in repo |
| Staging Verified | Controlled staging proof per [`STAGING_VERIFICATION.md`](./STAGING_VERIFICATION.md) |
| Live Provider Verified | Authorized real provider acceptance + reconciled events |
| Production Approved | Human sign-off to enable dealers on production |

---

## Platform gates

| Item | Dev | Staging | Live provider | Prod approved |
|---|---|---|---|---|
| Migration 022 applied | ☑ (PGlite/local migrations) | ☐ host apply | — | ☐ |
| Startup instrumentation / env validation | ☑ code | ☐ host | — | ☐ |
| Mock never bills wallet | ☑ (tests + 10k load) | ☑ local sim | — | ☐ |
| Delivery + billing states | ☑ | ☑ code path | — | ☐ |
| Dispatch cron + `COMM_DISPATCH_SECRET` | ☑ code/auth helper | ☐ host cron | — | ☐ |
| Channel kill switches | ☑ enforced on dispatch | ☐ host drill | — | ☐ |
| Active pricing (not draft seeds) | ☐ | ☐ | — | ☐ |
| Staging/prod secrets in secret store only | ☐ | ☐ | — | ☐ |

See [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md) before flipping any Live provider or Prod approved boxes.

---

## Channel gates

### SMS (MSG91)

| Gate | Status | Sign-off | Date |
|---|---|---|---|
| Development Verified | ☑ code + tests | | |
| Staging Verified | ☐ | | |
| Live Provider Verified | ☐ | | |
| Production Approved | ☐ | | |

### Email (SES)

| Gate | Status | Sign-off | Date |
|---|---|---|---|
| Development Verified | ☑ SES SDK wired | | |
| Staging Verified | ☐ | | |
| Live Provider Verified | ☐ | | |
| Production Approved | ☐ | | |

### WhatsApp (Meta)

| Gate | Status | Sign-off | Date |
|---|---|---|---|
| Development Verified | ☑ Cloud API + signature enforcement + ES scaffold | | |
| Staging Verified | ☐ | | |
| Live Provider Verified | ☐ Embedded Signup + template delivery | | |
| Production Approved | ☐ | | |

### Wallet top-up (Razorpay)

| Gate | Status | Sign-off | Date |
|---|---|---|---|
| Development Verified | ☑ order/verify/webhook path | | |
| Staging Verified (test keys) | ☐ | | |
| Live Provider Verified (live keys) | ☐ | | |
| Production Approved | ☐ | | |

---

## Pre-production freeze

- [ ] No `COMMUNICATIONS_PROVIDER_MODE=mock` on production host  
- [ ] WhatsApp unsigned webhooks rejected  
- [ ] MSG91/SES/WA webhook URLs pointed at production with secrets rotated  
- [ ] Only `active` pricing used  
- [ ] Dealer launch entitlements reviewed  
- [ ] Rollback plan: set channels off via `COMMUNICATIONS_ENABLED_CHANNELS` or pause campaigns  
- [ ] On-call owner named  

## Explicit non-goals for this checklist

- Automatic production deploy  
- Bulk promotional campaigns during verification  
- Claiming PASS for live providers from mock/load harness alone  
