# Implementation & Go-Live

_Sambhal Property Dealer OS — Document Pack v1.0 — 1 December 2026_

| Feature | Status | Entitlement | Notes |
|---|---|---|---|
| Multi-tenant dealer accounts | LIVE | — | Each dealer has an isolated account_id for data, users, and billing. |
| Dealer portal dashboard | LIVE | — | Authenticated workspace for day-to-day dealer operations. |
| Public microsite | LIVE | — | Custom domain automation and full white-label DNS not production-complete. |
| Multi-brand & projects | LIVE | multi_brand | Tenant → Brands → Projects → Properties hierarchy. |
| Property inventory CRM | LIVE | inventory | Create, edit, and manage sale/rent listings. |
| CSV inventory import/export | LIVE | csv_import | Bulk upload with preview and confirm. |
| Lead CRM pipeline | LIVE | lead_crm | Operational lead statuses without hot/warm scoring. |
| Smart follow-ups | LIVE | — | Prioritised follow-up recommendations for the dealer desk. |
| Site visits & callbacks | LIVE | — | Schedule visits and manage callback requests. |
| Quotations, brochures, comparisons, QR | LIVE | — | Sales collateral and sharing tools. |
| WhatsApp Cloud API setup | PARTIAL | whatsapp_inbox | Requires Meta WhatsApp Business app, webhook URL, and App Review for production messaging outside test numbers. |
| WhatsApp inbox & human takeover | LIVE | whatsapp_inbox | Unified conversation inbox with BOT_ACTIVE / HUMAN_TAKEOVER. |
| WhatsApp property bot | PARTIAL | whatsapp_bot | Production quality depends on WA live connection and optional LLM key. |
| WhatsApp campaigns | PARTIAL | whatsapp_campaigns | Templated outreach campaigns to lead lists. |
| Automations engine | LIVE | automations | Rule-based follow-up jobs with DB-backed queue. |
| Agent routing | LIVE | multi_agent (related limits) | Route enquiries to available agents or queue. |
| Portal integrations (99acres, Housing, Magicbricks, Justdial, NoBroker) | PARTIAL | portal_integrations | Most portals remain placeholder until official APIs and live verification succeed. |
| Meta Ads — OAuth & account connection (Phase 9E) | PARTIAL | ad_manager | Needs META_APP_ID/SECRET, redirect URI, App Review for Advanced Access. |
| Meta Ads — campaign management (Phase 9F) | PARTIAL | ad_manager / meta_ads_publish / meta_ads_insights | Live E2E on paid Ad Accounts, Meta Ad Preview API, and full carousel publish still pending. App Review required. |
| Meta Lead Ads → CRM attribution | LIVE | ad_manager (for connection); ingest preserves CRM rules | Webhook leads land in CRM with campaign/ad identifiers. |
| Manual cash subscription & entitlements | LIVE | — | Dealer requests plan; Super Admin verifies payment and enables features. |
| Super Admin console | LIVE | — | Platform ops for dealers, subscriptions, entitlements. |
| Security baseline (auth, CSRF, rate limits, encryption) | PARTIAL | — | Distributed rate limiting, Postgres RLS, WAF, APM, and hosted backups require production configuration. |
| DPDP privacy & consent | PARTIAL | — | Counsel sign-off and org processes required for full compliance claim. |
| Razorpay online billing | PARTIAL | — | Cash/manual path is the primary Phase 9 subscription model for many dealers. |
| EdTech / Fitness / Events verticals | PENDING | — | Deferred product packaging. |
| Lead scoring / buyer-intent ML | PENDING | — | Future phase only if product revisits. |
| Custom microsite domains | PENDING | — | Planned for later production hardening. |
| Full Meta Ad Preview API & carousel publish | PENDING | — | Tracked under Ads Release follow-ups. |
| Production portal API adapters (live listing publish) | PENDING | — | Requires partner API credentials and per-portal certification. |

## Details

### Multi-tenant dealer accounts (LIVE)
Each dealer has an isolated account_id for data, users, and billing.

Registration or Super Admin provisioning creates an account. All CRM, inventory, WhatsApp, and ads data is scoped to that tenant. Cross-tenant access is blocked server-side.

### Dealer portal dashboard (LIVE)
Authenticated workspace for day-to-day dealer operations.

Dealers sign in at /login and use /portal modules (leads, inventory, WhatsApp, ads, billing). Super Admin can switch tenants.

### Public microsite (LIVE)
Brandable property website at /site/[slug] for enquiries.

Dealers configure templates, contact details, and featured listings. Visitors submit enquiries that create CRM leads with source attribution. Custom domain DNS/TLS automation remains pending.
Pending: Custom domain automation and full white-label DNS not production-complete.

### Multi-brand & projects (LIVE)
Tenant → Brands → Projects → Properties hierarchy.

Enabled via multi_brand entitlement. Dealers manage multiple brands/projects under one account without mixing inventory incorrectly.
Entitlement: multi_brand

### Property inventory CRM (LIVE)
Create, edit, and manage sale/rent listings.

Listings store price, availability, location, media, and project links. Inventory is the source of truth for bot answers — prices are never invented.
Entitlement: inventory

### CSV inventory import/export (LIVE)
Bulk upload with preview and confirm.

Dealer uploads CSV, reviews preview rows, then confirms. Server enforces csv_import entitlement and listing limits.
Entitlement: csv_import

### Lead CRM pipeline (LIVE)
Operational lead statuses without hot/warm scoring.

Leads capture name, phone, email, source, consent, and timeline activities. Statuses follow operational CRM workflow. Lead scoring / intent probability is explicitly out of V1 scope.
Entitlement: lead_crm

### Smart follow-ups (LIVE)
Prioritised follow-up recommendations for the dealer desk.

Recommendations use CRM state and activity signals (e.g. P55/P15 style priority bands in UI) to suggest who to call next. Not a buyer-intent ML score.

### Site visits & callbacks (LIVE)
Schedule visits and manage callback requests.

Visit outcomes and callbacks are logged against leads. Double-booking safeguards apply where implemented.

### Quotations, brochures, comparisons, QR (LIVE)
Sales collateral and sharing tools.

Dealers generate quotations, brochures, comparison links, and QR posters tied to listings/microsite URLs for offline-to-online capture.

### WhatsApp Cloud API setup (PARTIAL)
Secure WA Business connection for inbox and messaging.

Dealer (with whatsapp_inbox entitlement) enters Phone Number ID, WABA, and token. Credentials are encrypted server-side. Connection is Connected only after a successful Graph test. Demo mode stays simulated.
Entitlement: whatsapp_inbox
Pending: Requires Meta WhatsApp Business app, webhook URL, and App Review for production messaging outside test numbers.

### WhatsApp inbox & human takeover (LIVE)
Unified conversation inbox with BOT_ACTIVE / HUMAN_TAKEOVER.

Messages land in /portal/inbox. Agents can take over from the bot and release back. Opt-out and consent checks apply before sends.
Entitlement: whatsapp_inbox

### WhatsApp property bot (PARTIAL)
Automated replies from real inventory.

Bot answers from listings/projects. Optional OpenAI if configured; otherwise heuristic replies. Never invents prices.
Entitlement: whatsapp_bot
Pending: Production quality depends on WA live connection and optional LLM key.

### WhatsApp campaigns (PARTIAL)
Templated outreach campaigns to lead lists.

Dealers select audience and templates under whatsapp_campaigns entitlement. Demo sends are marked simulated.
Entitlement: whatsapp_campaigns

### Automations engine (LIVE)
Rule-based follow-up jobs with DB-backed queue.

Automation rules enqueue jobs processed with SKIP LOCKED, retries, and reclaim. Gated by automations entitlement.
Entitlement: automations

### Agent routing (LIVE)
Route enquiries to available agents or queue.

Availability-aware routing assigns leads; when no agent is free, work is queued.
Entitlement: multi_agent (related limits)

### Portal integrations (99acres, Housing, Magicbricks, Justdial, NoBroker) (PARTIAL)
Listing distribution and lead ingest adapters.

Gated by portal_integrations. Demo mode uses simulated adapters and never claims live publication. Production onboarding wizard documents blockers.
Entitlement: portal_integrations
Pending: Most portals remain placeholder until official APIs and live verification succeed.

### Meta Ads — OAuth & account connection (Phase 9E) (PARTIAL)
Secure Facebook/Instagram business connection for dealers.

Connect Meta OAuth, encrypt tokens, discover Pages/Ad Accounts/IG/lead forms, subscribe leadgen webhooks, health states, disconnect/reconnect. Tokens never reach the browser.
Entitlement: ad_manager
Pending: Needs META_APP_ID/SECRET, redirect URI, App Review for Advanced Access.

### Meta Ads — campaign management (Phase 9F) (PARTIAL)
Create/manage Facebook & Instagram ad campaigns from Sambhal.

ODAX campaigns, ad sets with HOUSING Special Ad Category validation, creatives, publish review with confirm_publish + idempotency, pause/resume, insights sync. Demo campaigns never spend. Meta bills the dealer Ad Account directly.
Entitlement: ad_manager / meta_ads_publish / meta_ads_insights
Pending: Live E2E on paid Ad Accounts, Meta Ad Preview API, and full carousel publish still pending. App Review required.

### Meta Lead Ads → CRM attribution (LIVE)
Webhook leads land in CRM with campaign/ad identifiers.

Signature verification (when secret set), page→tenant resolution, dedupe by lead id, consent recording, campaign/ad set/ad attribution fields.
Entitlement: ad_manager (for connection); ingest preserves CRM rules

### Manual cash subscription & entitlements (LIVE)
Dealer requests plan; Super Admin verifies payment and enables features.

Dealer submits request from Billing. Admin records UPI/Bank/Cash payment, approves plan, and can override features (WhatsApp, Ads, Portals, limits). Requests never auto-activate features.

### Super Admin console (LIVE)
Platform ops for dealers, subscriptions, entitlements.

/admin for dealers overview; /admin/subscriptions for approvals; /admin/entitlements for feature matrix; billing console for payments.

### Security baseline (auth, CSRF, rate limits, encryption) (PARTIAL)
Production-oriented hardening for portal and APIs.

Session cookies, API 401/403 JSON, CSRF Origin checks, in-memory rate limits, encrypted WA/Meta/portal credentials, audit logs.
Pending: Distributed rate limiting, Postgres RLS, WAF, APM, and hosted backups require production configuration.

### DPDP privacy & consent (PARTIAL)
Consent ledger and privacy operational helpers.

Consent records on lead capture channels; DSAR/retention playbooks documented. Legal/DPO organisational steps remain external.
Pending: Counsel sign-off and org processes required for full compliance claim.

### Razorpay online billing (PARTIAL)
Optional online checkout path alongside cash subscriptions.

Checkout/verify/webhook flows exist for card/UPI online payments where configured.
Pending: Cash/manual path is the primary Phase 9 subscription model for many dealers.

### EdTech / Fitness / Events verticals (PENDING)
Explicitly out of Property V1 scope.

Not built. Property-dealer vertical is the sole V1 focus.
Pending: Deferred product packaging.

### Lead scoring / buyer-intent ML (PENDING)
Out of V1 scope by product decision.

Not written to CRM UI. Historical score columns unused.
Pending: Future phase only if product revisits.

### Custom microsite domains (PENDING)
Automatic DNS/TLS for dealer custom domains.

Not production-complete; dealers use /site/[slug] today.
Pending: Planned for later production hardening.

### Full Meta Ad Preview API & carousel publish (PENDING)
Richer creative preview and carousel ads.

Local HTML preview exists; Meta-generated preview and full carousel path incomplete.
Pending: Tracked under Ads Release follow-ups.

### Production portal API adapters (live listing publish) (PENDING)
Real 99acres/Housing/etc. publish after official API access.

Capability matrix marks portals as placeholder until live verification.
Pending: Requires partner API credentials and per-portal certification.

<!-- mode=golive -->