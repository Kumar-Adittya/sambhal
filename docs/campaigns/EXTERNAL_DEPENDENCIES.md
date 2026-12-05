# External dependencies (human access / approval required)

Updated: 2026-12-05 — **Razorpay communication wallet top-up removed from launch blockers** (admin-managed credits).

| Dependency | Needed for | Who must act | Blocking launch? | Notes |
|---|---|---|---|---|
| Staging HTTPS host + secrets | Staging proofs | DevOps | **Yes** | See owner handoff |
| Staging Postgres + migration 022 | Staging | DevOps/DBA | **Yes** | |
| AWS SES identity + IAM | Email live | Cloud/ops | **Yes** for email | |
| MSG91 + DLT template/sender | SMS live | Messaging ops | **Yes** for SMS | |
| Meta app / WABA / template | WA live | Product + Meta | **Yes** for WA | |
| Internal allowlisted recipients | Proofs | QA | **Yes** | |
| Active `provider_pricing` | Live billing | Finance | **Yes** for live | |
| Admin credit ops process | Wallet funding | Super admin | **Yes** (process) | `/admin/communications-wallet` |
| Razorpay **test/live keys for wallet top-up** | Self-serve recharge | Finance | **No** | **Deferred – future self-service wallet recharge enhancement** |
| Razorpay keys for SaaS subscription | Plan checkout | Finance | Separate from campaigns | Preserve existing billing |

## How to fund dealer wallets at launch

1. Super admin opens `/admin/communications-wallet`.  
2. Search dealer → confirm → credit with reason + reference.  
3. Dealer sees balance on `/portal/campaigns?tab=credits` and the admin-managed recharge message.  

To reactivate Razorpay top-up later: set `COMMUNICATIONS_WALLET_TOPUP_ENABLED=1` (+ public mirror) and follow prior live proof procedures — code remains in `wallet-topup.ts`.
