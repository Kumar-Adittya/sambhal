# External dependencies (human access / approval required)

These cannot be completed by repository code alone. Status as of the staging prep pass.

| Dependency | Needed for | Who must act | Blocking? | Notes |
|---|---|---|---|---|
| AWS account + IAM for SES | Email live send / GetSendQuota | Cloud/ops | **Yes** for email | Region, keys or instance role |
| SES verified identity | From-address | Cloud/ops | **Yes** | Email or domain |
| SES sandbox exit or verified recipients | Deliverability in staging | AWS support / ops | **Yes** until out of sandbox | |
| SPF / DKIM / DMARC DNS | Email auth | DNS owner | **Yes** for trustworthy mail | |
| SNS / event destination → SES webhook | Bounce/complaint/delivery | Cloud/ops | Strongly recommended | Shared secret still required unless explicitly relaxed |
| MSG91 account | SMS | Messaging ops | **Yes** for SMS | |
| DLT Principal Entity registration | India SMS compliance | Legal/compliance + MSG91 | **Yes** | |
| DLT-approved template / flow id | Live SMS | Messaging ops | **Yes** | Maps to `MSG91_TEMPLATE_ID` |
| Approved sender header | Live SMS | MSG91 | **Yes** | `MSG91_SENDER_ID` |
| MSG91 DLR callback configuration | Delivery reconciliation | Messaging ops | **Yes** | Point to staging/prod `/api/webhooks/msg91` |
| Meta Developer App | WhatsApp | Product/engineering | **Yes** for WA | |
| Meta Business verification | WABA | Business admin | **Yes** | |
| Meta Tech Provider / Embedded Signup | Dealer self-serve WABA | Meta + Sambhal | **Yes** for ES | Needs `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` |
| Meta App Review permissions | Production ES / messaging | Meta review | **Yes** until approved | Document exact permission set in review ticket |
| Per-dealer WABA + phone | Live WA send | Each dealer + Meta | **Yes** | Manual config remains fallback |
| Approved WA template (test) | Live WA proof | Meta / WABA admin | **Yes** | |
| Razorpay test account | Wallet staging | Finance/ops | **Yes** for top-up staging | `rzp_test_` keys |
| Razorpay live account + webhook | Wallet production | Finance/ops | **Yes** for prod top-up | Register `/api/billing/webhook` |
| Staging host + secret manager | All staging | DevOps | **Yes** | Never commit secrets |
| Internal allowlisted mobiles/emails | Proof sends | QA | **Yes** | No promo blasts |
| Pricing verification (vendor quotes) | Active prices | Finance + admin | **Yes** for live billing | See pricing sheet |
| Production change approval | Go-live | Founder/ops | **Yes** | [`PRODUCTION_RELEASE_CHECKLIST.md`](./PRODUCTION_RELEASE_CHECKLIST.md) |

## Explicitly not required for staging prep in-repo

- BullMQ / Redis (SQL dispatch is sufficient for staging quotas)
- Rewriting campaign UI
- Sending promotional traffic

## How to unblock

1. Complete human rows above.  
2. Fill staging env from `.env.staging.example` into the secret store.  
3. Apply migration 022 with backup per [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md).  
4. Run `npm run verify:communications-staging` on the staging host.  
5. Execute [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md) and channel tables in [`STAGING_VERIFICATION.md`](./STAGING_VERIFICATION.md).  
6. Record evidence in / update [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md).  
7. Sign [`PRODUCTION_RELEASE_CHECKLIST.md`](./PRODUCTION_RELEASE_CHECKLIST.md) gates only after Live Provider Verified.  
