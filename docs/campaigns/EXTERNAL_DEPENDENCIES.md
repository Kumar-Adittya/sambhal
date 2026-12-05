# External dependencies (human access / approval required)

Updated: 2026-12-05 — Phase 10 staging pilot prep.  
Matrix: [`PROVIDER_READINESS_MATRIX.md`](./PROVIDER_READINESS_MATRIX.md) · Report: [`PHASE_10_STAGING_PILOT_REPORT.md`](./PHASE_10_STAGING_PILOT_REPORT.md).

| Dependency | Needed for | Who | Blocking? | Agent status |
|---|---|---|---|---|
| Staging HTTPS host | All staging | DevOps | **Yes** | **MISSING** |
| Secret manager / `.env.staging` | Config | DevOps | **Yes** | **MISSING** |
| Staging Postgres + backup + migrate 022 | DB | DevOps/DBA | **Yes** | **MISSING** |
| `COMM_DISPATCH_SECRET` + cron | Dispatch | DevOps | **Yes** | **MISSING** |
| Internal allowlist emails/phones | Proofs | QA | **Yes** | **MISSING** |
| Super admin + pilot dealer | Credits / pilot | Ops | **Yes** | **MISSING** |
| Operator written approval per live send | Proofs | Named operator | **Yes** | **MISSING** |
| AWS SES identity + IAM + DNS auth | Email | Cloud/DNS | **Yes** for email only | **MISSING** |
| SES event webhook registration | Email delivery | Cloud | Strongly yes | **MISSING** |
| MSG91 + DLT template/sender | SMS | Messaging | **Yes** for SMS only | **MISSING** |
| MSG91 DLR webhook | SMS delivery | Messaging | **Yes** for SMS | **MISSING** |
| Meta app / WABA / template / ES config | WhatsApp | Product + Meta | **Yes** for WA only | **MISSING** |
| Active `provider_pricing` per channel | Live billing | Finance | **Yes** when enabling | **MISSING** |
| Razorpay wallet top-up keys | Self-serve recharge | Finance | **No** | **Deferred** |
| Razorpay SaaS subscription keys | Plan checkout | Finance | Separate | Optional |

## Independent channel rule

Unblock **one** provider row at a time. Do not wait for SES + MSG91 + Meta together.

## How to unblock (owner)

1. [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md)  
2. Keep `COMMUNICATIONS_ENABLED_CHANNELS` empty or `none` on first boot (fail-closed).  
3. Complete readiness for one channel in the matrix.  
4. Fund pilot wallet via `/admin/communications-wallet`.  
5. Written operator approval → [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md).  
6. Enable only that channel; batch=1; internal pilot; then set back to `none` if pausing.  
