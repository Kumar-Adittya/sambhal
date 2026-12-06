# Staging end-to-end QA checklist

Use dedicated **test tenants** and **test phone numbers** only. Never real customer lists.

| # | Scenario | Prep | Pass criteria | Status |
|---|----------|------|---------------|--------|
| 1 | Dealer onboarding | Staging host | Tenant created; owner login works | NOT_VERIFIED |
| 2 | Tenant permissions | Two dealers | Cross-tenant API denied | NOT_VERIFIED |
| 3 | WhatsApp connection | Test WABA | Connected / pending honest | NOT_VERIFIED |
| 4 | Multiple phone numbers | Multi-connection | Routes by phone_number_id | NOT_VERIFIED |
| 5 | Template synchronization | Meta sync | Approved templates listed | NOT_VERIFIED |
| 6 | Contact management | CRM leads | Consent fields editable | NOT_VERIFIED |
| 7 | Audience creation | Segment/CSV | Audience count correct | NOT_VERIFIED |
| 8 | Campaign creation | WA template mapped | Campaign saved | NOT_VERIFIED |
| 9 | Campaign validation | Missing template/consent | Fail closed with reason | NOT_VERIFIED |
| 10 | Test dispatch | Cron/secret or Run now | Audience processed | NOT_VERIFIED |
| 11 | Inbound messages | Signed webhook | Inbox thread created | NOT_VERIFIED |
| 12 | Inbox assignment | Agent user | Assignment persisted | NOT_VERIFIED |
| 13 | Agent reply | Care window / template | Outbound accepted | NOT_VERIFIED |
| 14 | Bot execution | Bot enabled | Auto-reply within rules | NOT_VERIFIED |
| 15 | Agent handover | Bot → human | Mode switch audited | NOT_VERIFIED |
| 16 | Automation execution | Rule fire | Log without secrets | NOT_VERIFIED |
| 17 | Wallet reservation | Priced send | Balance reserved | NOT_VERIFIED |
| 18 | Wallet settlement | Accepted send | Settled ledger | NOT_VERIFIED |
| 19 | Wallet release | Failed send | Funds released | NOT_VERIFIED |
| 20 | Billing reports | Admin/dealer | Totals reconcile | NOT_VERIFIED |
| 21 | Payment test | Razorpay test mode | Signature + idempotent credit | NOT_VERIFIED |
| 22 | Opt-out / DND | STOP / DND flag | Blocks further promo | NOT_VERIFIED |
| 23 | Suspended connection | Admin suspend | Live send blocked | NOT_VERIFIED |
| 24 | Reauthorization | Expired token | Reauth required flag | NOT_VERIFIED |
| 25 | Webhook retries | Duplicate/retry | Ledger statuses correct | NOT_VERIFIED |
| 26 | Duplicate event protection | Replay same id | No double side-effects | NOT_VERIFIED |
| 27 | Dead-letter handling | Poison event | Visible + non-blocking | NOT_VERIFIED |
| 28 | Cross-tenant isolation | Two accounts | Zero leakage | NOT_VERIFIED |

Local mock/integration suites cover many CODE_VERIFIED paths; they do **not** mark this table STAGING_VERIFIED.
