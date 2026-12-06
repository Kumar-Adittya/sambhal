# Platform Feature Inventory

**Generated:** 2026-12-06  
**Commit baseline:** `e224cc8` (pre–this doc set)  
**Method:** Repository discovery of `src/app` (53 UI pages, 92 API routes), `migrations/` 001–026, `src/lib`, entitlement keys, and existing docs.  
**Rule:** Only features present in the repository. Statuses are evidence-backed; mock/demo is never marked live-ready.

### Status legend (implementation)

| Code | Meaning |
|------|---------|
| A | Complete code path + automated tests (fixture/mock) |
| B | Implemented; not fully verified against live providers |
| C | Partial (UI/API/demo gaps) |
| D | Missing |
| E | Blocked on third-party credentials/approval |
| F | Deprecated / disabled |

### Live readiness legend

| Code | Meaning |
|------|---------|
| AUTOMATED_TESTED | Fixture/mock tests only |
| SANDBOX_VERIFIED | Provider sandbox (not claimed here unless evidenced) |
| STAGING_LIVE_VERIFIED | Real staging provider traffic evidenced |
| PRODUCTION_READY | Explicit production certification |
| BLOCKED | Missing secrets, approval, or infrastructure |
| DEMO_ONLY | Works in demo/simulation only |

---

## 1. Marketing & public site

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 1.1 | Marketing | Homepage / product story | `/` | — | — | — | No | A | Manual | AUTOMATED_TESTED | — |
| 1.2 | Marketing | Book a demo | `/` dialog | `POST /api/demo-requests` | `demo_requests` | — | No | A | Partial | AUTOMATED_TESTED | CRM handoff ops |
| 1.3 | Marketing | Pricing CTA | `/pricing` → demo | — | — | — | No | C | — | DEMO_ONLY | Standalone pricing page |
| 1.4 | Auth | Login / logout / me | `/login` | `/api/auth/*` | `portal_users`, `auth_sessions` | — | Yes | A | phase9c | AUTOMATED_TESTED | — |
| 1.5 | Auth | Self-registration | `/register` | `POST /api/register` → 403 | — | — | — | F | — | BLOCKED | Intentionally disabled |
| 1.6 | Auth | Password reset | — | `POST /api/auth/password-reset` | `portal_users` | Email optional | Yes | B | Partial | BLOCKED | Delivery depends on SES |
| 1.7 | Legal | Privacy / terms | `/privacy`, `/terms` | — | — | — | No | A | — | AUTOMATED_TESTED | — |
| 1.8 | Onboarding | Post-login wizard | `/onboarding` | `/api/onboarding*` | `dealer_profiles`, subscriptions | Razorpay optional | Yes | B | Partial | BLOCKED | Live payment |

---

## 2. Dealer portal shell & settings

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 2.1 | Portal | Dashboard KPIs | `/portal` | SQL via page | `leads`, visits, etc. | — | Yes | A | journeys | AUTOMATED_TESTED | — |
| 2.2 | Portal | Settings / profile | `/portal/settings` | `/api/settings` | `dealer_profiles`, `accounts` | — | Yes | A | Partial | AUTOMATED_TESTED | — |
| 2.3 | Portal | In-portal onboarding | `/portal/onboarding` | `/api/onboarding` | checklist state | — | Yes | B | Partial | AUTOMATED_TESTED | — |
| 2.4 | Portal | Account switcher (super admin) | portal chrome | `POST /api/session` | sessions | — | Cross | A | — | AUTOMATED_TESTED | — |
| 2.5 | Entitlements | Feature gating UI | `feature-locked` | `requireFeature` | `plan_features`, overrides | — | Yes | A | billing/phase9 | AUTOMATED_TESTED | Live plan enforcement with payments |

---

## 3. Lead management / CRM

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 3.1 | CRM | Lead list / search | `/portal/leads` | `GET /api/leads` | `leads` | — | Yes | A | journeys/phase8 | AUTOMATED_TESTED | — |
| 3.2 | CRM | Lead detail / status / notes | `/portal/leads/[id]` | `PATCH /api/leads/[id]` | `leads`, `lead_activities` | — | Yes | A | Partial | AUTOMATED_TESTED | — |
| 3.3 | CRM | Public lead capture (microsite) | `/site/...` | `POST /api/leads` via slug | `leads` | — | Yes | A | Partial | AUTOMATED_TESTED | — |
| 3.4 | CRM | Follow-up recommendations | `/portal/follow-ups` | `/api/leads/recommendations` | activities | — | Yes | A | whatsapp suite | AUTOMATED_TESTED | — |
| 3.5 | CRM | Site visits | `/portal/visits` | `/api/visits` | `visits` | n8n optional | Yes | A | Partial | AUTOMATED_TESTED | — |
| 3.6 | CRM | Callbacks | `/portal/callbacks` | `/api/callbacks` | `callback_requests` | — | Yes | A | Partial | AUTOMATED_TESTED | — |
| 3.7 | CRM | CSV inventory import/export | properties UI | `/api/inventory/csv` | import/export jobs | — | Yes | B | Partial | AUTOMATED_TESTED | Lead CSV import (listings only) |
| 3.8 | CRM | Lead assignment rules | integrations | portal rules APIs | `lead_assignment_rules` | — | Yes | B | portals | AUTOMATED_TESTED | Live portal volume |
| 3.9 | CRM | Duplicate detection | ingest paths | portal lead-ingest | `leads` | — | Yes | B | portals | AUTOMATED_TESTED | Cross-channel unified dedupe |

---

## 4. Property listings & inventory

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 4.1 | Inventory | Property list/create/edit/delete | `/portal/properties*` | `/api/listings*` | `listings` | — | Yes | A | phase8 | AUTOMATED_TESTED | — |
| 4.2 | Inventory | Brands / projects | `/portal/brands` | `/api/brands` | `brands`, `projects` | — | Yes | A | Partial | AUTOMATED_TESTED | Entitlement `multi_brand` |
| 4.3 | Inventory | Images / docs | property forms | listings fields | `listings` | DB/base64 paths | Yes | C | — | AUTOMATED_TESTED | Object storage CDN |
| 4.4 | Inventory | Compare links | `/portal/compare` | `/api/compare` | `property_comparisons` | — | Yes | A | — | AUTOMATED_TESTED | — |
| 4.5 | Inventory | Brochures | `/portal/brochures` | `/api/brochures` | `brochures` | — | Yes | A | inbox | AUTOMATED_TESTED | — |
| 4.6 | Inventory | Quotations | `/portal/quotations*` | `/api/quotations*` | quotations* | — | Yes | A | Partial | AUTOMATED_TESTED | — |
| 4.7 | Inventory | QR codes | `/portal/qr` | `/api/qr*` | `property_qr_codes` | — | Yes | A | — | AUTOMATED_TESTED | — |

---

## 5. Microsite

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 5.1 | Microsite | Editor / publish | `/portal/microsite` | `/api/microsite` | `microsite_settings` | — | Yes | A | Partial | AUTOMATED_TESTED | Custom domains |
| 5.2 | Microsite | Public site | `/site/[slug]*` | CTA `/api/cta` | listings, leads | — | Yes | A | Partial | AUTOMATED_TESTED | — |

---

## 6. WhatsApp & inbox

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 6.1 | WhatsApp | Inbox UI | `/portal/inbox` | `/api/inbox*` | conversations, messages | Meta WA | Yes | A | test:whatsapp | AUTOMATED_TESTED | Live Meta traffic |
| 6.2 | WhatsApp | Cloud API connect / config | `/portal/whatsapp` | `/api/whatsapp/config` | `account_wa`, `wa_credentials` | Meta Graph | Yes | B | phase6/meta | BLOCKED | Staging secrets |
| 6.3 | WhatsApp | Webhook verify + inbound | — | `/api/webhooks/whatsapp` | messages, evidence | Meta | Yes | B | fixtures | BLOCKED | Staging webhook |
| 6.4 | WhatsApp | Template sync / send | portal + inbox | templates/sync, cloud-api | `wa_message_templates` | Meta | Yes | B | fixtures | BLOCKED | Live Graph |
| 6.5 | WhatsApp | Embedded Signup | WA page | embedded-signup APIs | oauth states | Meta App | Yes | C | — | BLOCKED | App Review / config_id |
| 6.6 | WhatsApp | Bot / automations reply | inbox | `/api/whatsapp/bot` | `wa_bot_*` | Meta | Yes | B | Partial | DEMO_ONLY / BLOCKED | Live bot |
| 6.7 | WhatsApp | Certification evidence ledger | `/admin/whatsapp` | admin evidence/probe | `wa_certification_evidence` | — | Ops | A | evidence suite | AUTOMATED_TESTED | Live rows |
| 6.8 | WhatsApp | Opt-out / care window | inbox gates | cloud-api / inbound | `wa_opt_outs` | — | Yes | A | whatsapp | AUTOMATED_TESTED | Live enforcement proof |

---

## 7. Communications campaigns (SMS / Email / WhatsApp)

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 7.1 | Campaigns | Campaign CRUD / schedule | `/portal/campaigns` | `/api/campaigns`, communications/* | `marketing_campaigns`, `campaign_messages` | MSG91, SES, WA | Yes | A | test:communications | AUTOMATED_TESTED | Live providers |
| 7.2 | Campaigns | Audience / segments | campaigns UI | audience, segments | `audience_segments`, suppression | — | Yes | A | communications | AUTOMATED_TESTED | — |
| 7.3 | Campaigns | Wallet / credits | campaigns + admin | wallet APIs | wallets, transactions | Razorpay optional | Yes | B | communications | BLOCKED | Live Razorpay top-up |
| 7.4 | Campaigns | Dispatch worker | — | `/api/webhooks/communications-dispatch` | campaign_messages | Cron external | Yes | B | communications | BLOCKED | Cron + secrets |
| 7.5 | Campaigns | Provider webhooks DLR | — | msg91, ses webhooks | `message_events` | MSG91, SES | Yes | B | Partial | BLOCKED | Provider secrets |

---

## 8. Meta Ads

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 8.1 | Ads | OAuth connect | `/portal/ads` | `/api/ads/oauth/*` | `meta_ad_connections` | Meta Marketing | Yes | B | phase9e/f | BLOCKED | META_APP_* |
| 8.2 | Ads | Campaign/ad set/creative/ad | ads UI | `/api/ads/campaigns`, creatives, assets | meta_ad_* | Meta Graph | Yes | B | phase9f | BLOCKED | Sandbox spend approval |
| 8.3 | Ads | Insights sync | ads UI | `/api/ads/insights` | insights tables/jobs | Meta | Yes | B | Partial | BLOCKED | Live sync |
| 8.4 | Ads | Leadgen webhook | — | `/api/webhooks/meta/leads` | `meta_ad_lead_events` | Meta | Yes | B | Partial | BLOCKED | App webhook |

---

## 9. Property portal integrations

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 9.1 | Portals | Connect / credentials encrypt | `/portal/integrations*` | `/api/portal/integrations` | `portal_accounts`, integrations | Partner APIs | Yes | B | test:portals | BLOCKED | Partner approval |
| 9.2 | Portals | Distribution / publish jobs | `/portal/distribution` | `/api/portal/distribution` | `portal_publish_jobs`, listings | 99acres/Housing/… | Yes | C | portals | DEMO_ONLY / E | Live REST adapters are placeholders (`awaiting_approval`) |
| 9.3 | Portals | Lead webhooks | — | `/api/webhooks/portals/[portal]` | webhook jobs/events | Portals | Yes | B | portals | BLOCKED | Signed secrets + partner feeds |
| 9.4 | Portals | 99acres XML feed | distribution | feeds.ts | `portal_feed_exports` | 99acres partner | Yes | C | portals | BLOCKED | Authorized feed upload |
| 9.5 | Portals | Housing.com | integrations | housing/adapter | portal_* | Housing API | Yes | C/E | portals | BLOCKED | Official API access |
| 9.6 | Portals | NoBroker | integrations | nobroker/* | portal_* | Manual/webhook | Yes | C/E | portals | BLOCKED | Partner process |
| 9.7 | Portals | Magicbricks / Justdial | integrations | adapters | portal_* | Partner | Yes | C/E | portals | BLOCKED | Credentials |
| 9.8 | Portals | Sync monitor / DLQ | `/portal/sync-monitor`, production | portal APIs | dead letters | — | Yes | A | portals | AUTOMATED_TESTED | — |
| 9.9 | Portals | Analytics | `/portal/portal-analytics` | page queries | portal_sync_logs | — | Yes | A | Partial | AUTOMATED_TESTED | Excludes demo from live counts |

---

## 10. Automations

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 10.1 | Automations | Rules CRUD | `/portal/automations` | `/api/automations` | `automation_rules` | — | Yes | A | whatsapp/phase6 | AUTOMATED_TESTED | — |
| 10.2 | Automations | Job processor | — | `/api/automations/jobs` | `automation_jobs` | WA/demo | Yes | A | phase6 | DEMO_ONLY / BLOCKED | Live WA sends |
| 10.3 | Automations | n8n bridge | — | `/api/webhooks/n8n` | — | n8n | Optional | C | — | BLOCKED | Secret + workflows |

---

## 11. Billing & subscriptions

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 11.1 | Billing | Plans / entitlements | `/portal/billing`, admin | billing + features | plans, subscriptions, overrides | — | Yes | A | test:billing (partial flake) | AUTOMATED_TESTED | — |
| 11.2 | Billing | Razorpay checkout | `/billing/*` | checkout/verify/webhook | payments, invoices | Razorpay | Yes | B | Partial | BLOCKED | Live keys |
| 11.3 | Billing | Manual subscription requests | portal + admin | requests APIs | `subscription_requests` | — | Yes | A | phase9 | AUTOMATED_TESTED | — |
| 11.4 | Billing | Usage limits enforcement | feature gates | `canUseFeature` | usage_records | — | Yes | A | phase9 | AUTOMATED_TESTED | Live metering volume |
| 11.5 | Billing | Checkout demo path | `/billing/checkout-demo` | verify demo | — | — | — | C | — | DEMO_ONLY | — |

---

## 12. Admin / platform ops

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 12.1 | Admin | Tenant list / create | `/admin` | `/api/admin/tenants` | `accounts` | — | Ops | A | Partial | AUTOMATED_TESTED | — |
| 12.2 | Admin | Entitlements console | `/admin/entitlements` | `/api/admin/features` | overrides | — | Ops | A | phase9 | AUTOMATED_TESTED | — |
| 12.3 | Admin | Billing console | `/admin/billing` | `/api/admin/billing` | billing | — | Ops | A | Partial | AUTOMATED_TESTED | — |
| 12.4 | Admin | Subscriptions queue | `/admin/subscriptions` | subscription-requests | requests | — | Ops | A | Partial | AUTOMATED_TESTED | — |
| 12.5 | Admin | Communications wallet grant | `/admin/communications-wallet` | admin wallet | wallets | — | Ops | A | communications | AUTOMATED_TESTED | — |
| 12.6 | Admin | WhatsApp health / evidence | `/admin/whatsapp` | health/probe/evidence | evidence | Meta | Ops | A | whatsapp | BLOCKED live | Staging Meta |
| 12.7 | Admin | Demo requests inbox | `/admin/demo-requests` | reads `demo_requests` | demo_requests | — | Ops | A | — | AUTOMATED_TESTED | — |

---

## 13. Reporting

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 13.1 | Reports | Custom reports / export | `/portal/reports` | `/api/reports*` | multi | — | Yes | B | Partial | AUTOMATED_TESTED | BI warehouse |
| 13.2 | Reports | Campaign reports | campaigns | `/api/communications/reports` | message_events | — | Yes | A | communications | AUTOMATED_TESTED | Live DLR |

---

## 14. Security & platform infrastructure (capabilities)

| # | Module | Feature | Frontend | Backend API | Tables | External deps | Tenant | Impl | Tests | Live | Missing |
|---|--------|---------|----------|-------------|--------|---------------|--------|------|-------|------|---------|
| 14.1 | Security | Session auth + CSRF middleware | — | middleware | auth_sessions | — | Yes | A | phase9b/c/e | AUTOMATED_TESTED | — |
| 14.2 | Security | Credential encryption | — | portal/WA credentials | encrypted cols | `PORTAL_CREDENTIALS_KEY` | Yes | A | portals/whatsapp | BLOCKED without key | Staging key |
| 14.3 | Security | Rate limiting | — | various | — | — | — | A | phase9b | AUTOMATED_TESTED | Edge WAF |
| 14.4 | Infra | Health check | — | `/api/health` | — | DB | — | A | — | AUTOMATED_TESTED | Deep monitoring |
| 14.5 | Infra | Background queues | — | webhook/cron triggers | job tables | External cron | — | B | jobs tests | BLOCKED | Managed workers/cron |
| 14.6 | Infra | Attachments | inbox | `/api/inbox/upload` | `inbox_attachments` | DB base64 | Yes | C | inbox | AUTOMATED_TESTED | Blob/S3 |

---

## Counts (discovered)

| Surface | Count |
|---------|------:|
| UI pages (`page.tsx`) | 53 |
| API route handlers | 92 |
| SQL migrations (app track) | 026 |
| Portal providers in catalog | 5 (99acres, Housing, Magicbricks, Justdial, NoBroker) |
| Communication providers coded | MSG91, SES, WhatsApp Cloud |
| Payment provider coded | Razorpay |
| Ads provider coded | Meta Marketing / Lead Ads |

---

## Honest summary

- **Strongest (code + automated tests):** CRM core, listings, microsite, portal isolation tests, communications mock pipeline, billing entitlements, WhatsApp fixture/inbox, security suites.
- **Hybrid / demo-heavy:** WhatsApp live, portal publish adapters, Meta ads publish, Razorpay, MSG91/SES live.
- **Explicitly not live-ready without operators:** Meta WhatsApp staging (BLOCKED evidence), portal partner APIs, Meta Ads spend, production cron/workers, object storage.

See also: `THIRD_PARTY_INTEGRATION_MATRIX.md`, `MASTER_PRODUCTION_READINESS_REPORT.md`.
