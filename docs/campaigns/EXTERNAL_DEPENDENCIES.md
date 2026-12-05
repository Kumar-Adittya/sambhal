# External dependencies (human access / approval required)

Status as of **2026-12-05 Final Staging Execution attempt**: agent has **no** staging host, secret store, or provider credentials. Live work is **BLOCKED**. Unblock via [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md).

| Dependency | Needed for | Who must act | Blocking? | Agent status |
|---|---|---|---|---|
| Staging HTTPS host (Preview/VM) | All staging | DevOps | **Yes** | **MISSING** |
| Secret manager / `.env.staging` | Config | DevOps | **Yes** | **MISSING** |
| Staging Postgres + backup | Migration 022 | DevOps/DBA | **Yes** | **MISSING** |
| Dispatch cron + `COMM_DISPATCH_SECRET` | Queue drain | DevOps | **Yes** | **MISSING** |
| AWS account + IAM for SES | Email live send | Cloud/ops | **Yes** for email | **MISSING** |
| SES verified identity | From-address | Cloud/ops | **Yes** | **MISSING** |
| SES sandbox exit or verified recipients | Deliverability | AWS / ops | **Yes** until out of sandbox | **MISSING** |
| SPF / DKIM / DMARC DNS | Email auth | DNS owner | **Yes** | **MISSING** |
| SNS / event destination → SES webhook | Bounce/complaint/delivery | Cloud/ops | Strongly recommended | **MISSING** |
| MSG91 account | SMS | Messaging ops | **Yes** for SMS | **MISSING** |
| DLT Principal Entity registration | India SMS compliance | Legal + MSG91 | **Yes** | **MISSING** |
| DLT-approved template / flow id | Live SMS | Messaging ops | **Yes** | **MISSING** |
| Approved sender header | Live SMS | MSG91 | **Yes** | **MISSING** |
| MSG91 DLR callback configuration | Delivery reconciliation | Messaging ops | **Yes** | **MISSING** |
| Meta Developer App | WhatsApp | Product/engineering | **Yes** for WA | **MISSING** |
| Meta Business verification | WABA | Business admin | **Yes** | **MISSING** |
| Meta Tech Provider / Embedded Signup | Dealer self-serve WABA | Meta + Sambhal | **Yes** for ES | **MISSING** |
| Meta App Review permissions | Production ES / messaging | Meta review | **Yes** until approved | **MISSING** |
| Per-dealer WABA + phone | Live WA send | Dealer + Meta | **Yes** | **MISSING** |
| Approved WA template (test) | Live WA proof | Meta / WABA admin | **Yes** | **MISSING** |
| Razorpay test account (`rzp_test_`) | Wallet staging | Finance/ops | **Yes** for top-up staging | **MISSING** |
| Razorpay live account + webhook | Wallet production | Finance/ops | **Yes** for prod top-up | Not started (correct) |
| Internal allowlisted mobiles/emails | Proof sends | QA | **Yes** | **MISSING** |
| Active pricing (vendor quotes) | Live billing | Finance + admin | **Yes** | **MISSING** |
| One internal pilot dealer | Internal Pilot Verified | Ops | **Yes** after Live Provider | **MISSING** |
| Production change approval | Go-live | Founder/ops | **Yes** | Not requested |

## Explicitly not required for this blocked stop

- Rebuilding campaign UI  
- BullMQ / Redis  
- Sending promotional traffic  
- Fabricating Live Provider Verified evidence  
- Production deploy  

## How to unblock

1. Complete **MISSING** rows above (start with staging host + secrets + DB).  
2. Follow [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md).  
3. Fill staging env from [`.env.staging.example`](../../.env.staging.example) (`COMM_STAGING_MAX_BATCH=1`, empty enabled channels until verified).  
4. Apply migration 022 with backup per [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md).  
5. Run `npm run verify:communications-staging` on the staging host.  
6. Execute [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md) per channel.  
7. Record evidence in [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md).  
8. Internal pilot for one dealer only after Live Provider Verified.  
9. Sign [`PRODUCTION_RELEASE_CHECKLIST.md`](./PRODUCTION_RELEASE_CHECKLIST.md) only after Internal Pilot Verified — still no automatic production deploy.  
