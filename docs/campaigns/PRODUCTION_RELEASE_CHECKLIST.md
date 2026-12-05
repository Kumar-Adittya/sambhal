# Production release checklist

**Do not deploy automatically. Do not mark Live Provider Verified from mocks.**

Each messaging integration needs five gates. **Razorpay dealer wallet top-up is deferred** and is not required for launch.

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
| Migration 022 applied | ☑ local | ☐ host | — | — | ☐ |
| Admin-managed communication credits | ☑ | ☐ host | — | ☐ | ☐ |
| Razorpay wallet top-up | Deferred | — | — | — | — |
| Mock never bills wallet | ☑ | ☐ host | — | — | ☐ |
| Dispatch cron + kill switches | ☑ code | ☐ host | — | — | ☐ |
| Active pricing | ☐ | ☐ | — | — | ☐ |
| Staging secrets in secret store | ☐ | ☐ | — | — | ☐ |

---

## Channel gates

### SMS (MSG91) / Email (SES) / WhatsApp (Meta)

Development Verified ☑ · Staging / Live Provider / Internal Pilot / Production Approved remain ☐ until host proofs (unchanged blockers).

### Wallet funding

| Gate | Status |
|---|---|
| Admin credit/debit ledger | Development Verified ☑ |
| Dealer cannot self-credit | Development Verified ☑ |
| Razorpay self-serve top-up | **Deferred – future self-service wallet recharge enhancement** |
| SaaS subscription Razorpay | Out of campaign-wallet scope (preserve) |

---

## Pre-production freeze

- [ ] No `COMMUNICATIONS_PROVIDER_MODE=mock` on production host  
- [ ] `COMMUNICATIONS_WALLET_TOPUP_ENABLED` remains off unless finance re-enables top-up  
- [ ] WhatsApp unsigned webhooks rejected  
- [ ] Only `active` pricing used for live channels  
- [ ] Internal Pilot Verified before general dealer enable  
- [ ] On-call owner named  

## Explicit non-goals

- Automatic production deploy  
- Promotional blasts during verification  
- Requiring Razorpay wallet keys for communications launch  
