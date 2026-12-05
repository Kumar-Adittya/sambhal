# Production release checklist

**Do not deploy automatically. Do not mark Live Provider Verified from mocks.**  
**Final staging attempt 2026-12-05: STOPPED — missing staging host and credentials.**  
See [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md) and [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md).

Each integration needs five gates:

| Gate | Meaning |
|---|---|
| Development Verified | Unit/integration tests + code review in repo |
| Staging Verified | Host env, migration, cron, webhooks, HTTPS, startup validation |
| Live Provider Verified | Authorized real provider acceptance + reconciled delivery + billing |
| Internal Pilot Verified | One internal dealer; batch=1; monitored delivery/wallet/webhooks/reporting |
| Production Approved | Human sign-off to enable dealers on production |

---

## Platform gates

| Item | Dev | Staging | Live provider | Internal pilot | Prod approved |
|---|---|---|---|---|---|
| Migration 022 applied | ☑ local | ☐ **BLOCKED** | — | — | ☐ |
| Startup instrumentation / env validation | ☑ code | ☐ **BLOCKED** | — | — | ☐ |
| Mock never bills wallet | ☑ tests + 10k | ☐ host | — | — | ☐ |
| Delivery + billing states | ☑ | ☐ host | — | — | ☐ |
| Dispatch cron + `COMM_DISPATCH_SECRET` | ☑ code | ☐ **BLOCKED** | — | — | ☐ |
| Channel kill switches | ☑ | ☐ host drill | — | — | ☐ |
| HTTPS + webhook routes registered | ☐ | ☐ **BLOCKED** | — | — | ☐ |
| Active pricing (not draft seeds) | ☐ | ☐ **BLOCKED** | — | — | ☐ |
| Staging secrets in secret store only | ☐ | ☐ **BLOCKED** | — | — | ☐ |
| `COMM_STAGING_MAX_BATCH=1` + allowlists | ☑ code | ☐ **BLOCKED** | — | — | ☐ |

---

## Channel gates

### SMS (MSG91)

| Gate | Status | Sign-off | Date | Evidence (no secrets) |
|---|---|---|---|---|
| Development Verified | ☑ | | | tests 21/21 |
| Staging Verified | ☐ **BLOCKED** | | | needs host |
| Live Provider Verified | ☐ **BLOCKED** | | | needs DLT + test SMS |
| Internal Pilot Verified | ☐ **BLOCKED** | | | |
| Production Approved | ☐ **BLOCKED** | | | |

### Email (SES)

| Gate | Status | Sign-off | Date | Evidence (no secrets) |
|---|---|---|---|---|
| Development Verified | ☑ | | | SES SDK + tests |
| Staging Verified | ☐ **BLOCKED** | | | needs host |
| Live Provider Verified | ☐ **BLOCKED** | | | needs identity + test email |
| Internal Pilot Verified | ☐ **BLOCKED** | | | |
| Production Approved | ☐ **BLOCKED** | | | |

### WhatsApp (Meta)

| Gate | Status | Sign-off | Date | Evidence (no secrets) |
|---|---|---|---|---|
| Development Verified | ☑ | | | signatures + non-billable demo |
| Staging Verified | ☐ **BLOCKED** | | | needs host |
| Live Provider Verified | ☐ **BLOCKED** | | | needs WABA + template |
| Internal Pilot Verified | ☐ **BLOCKED** | | | |
| Production Approved | ☐ **BLOCKED** | | | |

### Wallet top-up (Razorpay)

| Gate | Status | Sign-off | Date | Evidence (no secrets) |
|---|---|---|---|---|
| Development Verified | ☑ | | | order/verify/webhook code |
| Staging Verified (test keys) | ☐ **BLOCKED** | | | needs `rzp_test_` |
| Live Provider Verified (live keys) | ☐ **BLOCKED** | | | do not use yet |
| Internal Pilot Verified | ☐ **BLOCKED** | | | |
| Production Approved | ☐ **BLOCKED** | | | |

---

## Pre-production freeze

- [ ] No `COMMUNICATIONS_PROVIDER_MODE=mock` on production host  
- [ ] WhatsApp unsigned webhooks rejected  
- [ ] MSG91/SES/WA webhook URLs pointed at production with secrets rotated  
- [ ] Only `active` pricing used  
- [ ] Dealer launch entitlements reviewed  
- [ ] Internal Pilot Verified complete before any general dealer enable  
- [ ] Rollback plan: set channels off via `COMMUNICATIONS_ENABLED_CHANNELS` or pause campaigns  
- [ ] On-call owner named  

## Explicit non-goals for this checklist

- Automatic production deploy  
- Bulk promotional campaigns during verification  
- Claiming PASS for live providers from mock/load harness alone  
- Enabling unrestricted campaigns  
