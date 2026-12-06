# Third-Party Integration Matrix

**Date:** 2026-12-06  
**Rule:** Only providers found in the repository. Official API availability for Housing/NoBroker is recorded as **Unknown/partner** unless confirmed in-code docs — never assume public APIs. Live test results are **Blocked** unless real staging evidence exists.

| Provider | Feature | API availability | Auth | Credentials required | Approval required | Webhook support | Current implementation | Sandbox | Live test result | Tenant requirements | Documentation |
|----------|---------|------------------|------|----------------------|-------------------|-----------------|------------------------|---------|------------------|---------------------|---------------|
| Meta WhatsApp Cloud API | Send/receive, templates, media | Confirmed (Graph) | Bearer token; Embedded Signup OAuth | Yes | Yes (Meta Business / App Review for ES) | Yes | Complete code; live BLOCKED | Meta test numbers | **Blocked** — no staging secrets | WABA, phone number id, token, templates, webhook | `docs/WHATSAPP_INTEGRATION.md`, `docs/whatsapp/*` |
| Meta WhatsApp | Webhook signature / verify | Confirmed | App secret + verify token | Yes | Yes | Yes | Implemented + evidence ledger | — | **Blocked** | Platform secrets on staging host | `META_LIVE_*` reports |
| Meta Marketing API | Ads, ad sets, creatives, publish | Confirmed | OAuth | Yes | Yes | Leadgen webhooks | Partial–complete code paths | Limited | **Blocked** — no META_APP on Vercel | Ad account, payment method at Meta | `docs/META_*.md` |
| Meta Lead Ads | Inbound leads | Confirmed | App secret signature | Yes | Yes | Yes `/api/webhooks/meta/leads` | Implemented | — | **Blocked** | Page + leadgen forms subscribed | `META_WEBHOOK_SETUP.md` |
| MSG91 | SMS campaigns / DLR | Confirmed | API key | Yes | Usually yes (India DLT) | Yes `/api/webhooks/msg91` | Implemented; mock mode default | Yes (provider) | **Blocked** | Auth key, sender, templates, DLT | `docs/campaigns/PROVIDER_*` |
| Amazon SES | Email campaigns / events | Confirmed | AWS keys | Yes | Domain verification | Yes `/api/webhooks/ses` | Implemented; mock default | Yes | **Blocked** | From domain, SNS/webhook secret | campaign provider docs |
| Razorpay | Subscriptions + wallet top-up | Confirmed | Key id/secret + webhook HMAC | Yes | Yes (merchant) | Yes `/api/billing/webhook` | Implemented; demo orders without keys | Test mode | **Blocked** | Merchant account, webhook secret | `docs/BILLING_INTEGRATION.md` |
| 99acres | Listing publish / leads | Partner / XML feed | Partner credentials | Yes | Yes | Yes `/api/webhooks/portals/99acres` | Feed gen + webhook ingest; live publish placeholder | Demo mode | **Blocked** | Partner feed approval | `docs/PORTAL_*` |
| Housing.com | Listing + leads | Partner / broker API (apply) | API key / partner | Yes | Yes | Yes `/api/webhooks/portals/housing` | Adapter scaffold + webhook; **no live HTTP publish** | Demo | **Blocked** | Broker API access | catalog `housing` |
| Magicbricks | Listing + leads | Partner | Channel partner | Yes | Yes | Yes | Scaffold + webhook/email paths | Demo | **Blocked** | Channel partner credentials | catalog |
| Justdial | Listing export / leads | CSV / email oriented | Partner | Often | Yes | Limited | CSV export + email leads | Demo | **Blocked** | Partner process | catalog |
| NoBroker | Listing / leads | Manual / partner (unknown public API) | Manual / webhook | Conditional | Yes / Unknown | Yes `/api/webhooks/portals/nobroker` | Manual strategy + webhook | Demo | **Blocked** | Partner agreement; no scrape | catalog `nobroker` |
| n8n | Automation bridge | N/A (self-host) | Shared secret | Optional | No | Yes `/api/webhooks/n8n` | Optional; unsigned if secret unset | Local | **Blocked** / optional | Operator-hosted n8n | route comments |
| Google Sheets | Listing sync | Not implemented | — | — | — | — | Table/label only; **no API client** | — | **Not implemented** | — | schema only |
| Supabase | Hosted Postgres | Optional | URL/keys | Conditional | No | — | Placeholder client; DB via `DATABASE_URL` | — | Infra choice | Postgres URL | `src/lib/supabase.ts` |
| Vercel | Hosting | Confirmed | Team | Yes | — | — | Project `sambhal` linked | Preview | Partial | — | vercel.json minimal |
| Neon/Prisma Postgres | Database | Confirmed in env pulls | Connection string | Yes | — | — | Prisma + SQL migrations | — | Used in prod-like env | Managed Postgres | prisma/ |

### Explicit non-integrations

- **No scraping** of Housing/NoBroker/99acres (disclaimed in production docs; not present in `src/`).
- **Portal live publish** returns `awaiting_approval` / demo simulation until partner APIs are authorized (`base-adapter` pattern).

### Platform vs tenant credentials

| Level | Examples |
|-------|----------|
| Platform | `WHATSAPP_APP_SECRET`, webhook verify tokens, `META_APP_ID/SECRET`, `MSG91_*`, `SES_*`, `RAZORPAY_*`, `COMM_DISPATCH_SECRET`, `PORTAL_WEBHOOK_SECRET`, `PORTAL_CREDENTIALS_KEY` |
| Tenant | WABA access token, phone_number_id, portal partner keys (encrypted), Meta ad account OAuth tokens, dealer Razorpay not required (platform merchant) |
