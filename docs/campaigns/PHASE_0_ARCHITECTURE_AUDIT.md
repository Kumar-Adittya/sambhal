# Phase 0 — Architecture audit

Audit date: 2026-12-05. This describes the Sambhal repository as it existed before the communication-platform migration, plus the constraints that shaped the implementation.

## 1. Existing architecture

```mermaid
flowchart LR
  Browser --> Next["Next.js App Router"]
  Next --> Session["HMAC session cookie"]
  Next --> SQL["src/lib/db.ts parameterized SQL"]
  SQL --> PG["Postgres when DATABASE_URL is set"]
  SQL --> PGlite["In-memory PGlite when DATABASE_URL is unset"]
  Next --> Leads["leads CRM"]
  Next --> Campaigns["marketing_campaigns"]
  Next --> WA["WhatsApp Cloud API"]
  Next --> Billing["Razorpay subscriptions"]
  Next --> Jobs["SQL job tables"]
```

There is no separate Express API. Route handlers live under `src/app/api`. The runtime does not use the Prisma client. `prisma/schema.prisma` and `migrations/*.sql` are two migration tracks. Local `npm run dev` unsets `DATABASE_URL` and boots PGlite, which executes every file in `migrations/`.

## 2. Technology stack

| Layer | What the repo uses |
|---|---|
| Frontend | Next.js 16.4.6, React 19, TypeScript, Tailwind, Radix |
| API | Next.js route handlers |
| Database | PostgreSQL or PGlite, raw SQL in `src/lib/db.ts` |
| ORM | Prisma schema exists. Application code does not import `@prisma/client` |
| Auth | Cookie `sambhal_session`, HMAC, roles `dealer_admin` and `super_admin` |
| Payments | Razorpay subscriptions in `src/lib/billing` |
| WhatsApp | Meta Cloud API in `src/lib/whatsapp` |
| Jobs | SQL tables reclaimed by `src/lib/jobs/recovery.ts` |
| Redis / BullMQ | Not present |
| SMS / SES | Not present before this work |

## 3. Reusable modules

- Leads are the contact database: `leads`, `lead_activities`, `communication_preferences`, `consent_records`.
- Message campaigns already exist: `marketing_campaigns`, `campaign_message_templates`, `campaign_audience`, `src/lib/campaigns.ts`, `src/app/(portal)/portal/campaigns`.
- WhatsApp send, opt-out, and inbound already exist: `src/lib/whatsapp/cloud-api.ts`, `campaign-send.ts`, `src/app/api/webhooks/whatsapp/route.ts`.
- Subscriptions, plans, entitlements, and Razorpay already exist: `src/lib/billing`.
- Consent history already exists: `src/lib/privacy/consent.ts`.
- Automations already exist: `src/lib/automations/engine.ts`.
- Credential encryption already exists: `encryptPortalCredentials`.
- Tenant scope is the session account from `getApiDealerContext()`. `dealer_admin` is locked to `user.account_id`. `super_admin` selects a tenant with the account slug cookie.

## 4. Existing database shape

Tenant-owned rows carry `account_id`. Important existing tables:

- `accounts`, `portal_users`, `dealer_profiles`
- `leads` with `consent`, `whatsapp_consent`, budget, location, status, source, `assigned_to_user_id`
- `marketing_campaigns`, `campaign_audience`, `campaign_message_templates`, `campaign_events`
- `wa_credentials`, `wa_message_templates`, `wa_opt_outs`, `conversations`
- `communication_preferences` with `sms_opt_in`, `email_opt_in`, `whatsapp_opt_in`
- `consent_records`, `privacy_audit_logs`
- `subscription_plans`, `subscriptions`, `usage_records` (plan metrics, not message charges)
- `automation_jobs`, `portal_publish_jobs`, `portal_webhook_jobs`

There is no contact-tag table and no city column on leads. Location is `preferred_location`. BHK lives on `listings`.

## 5. Tenant isolation

Isolation is application-level. Queries take `account_id` from the authenticated session. Postgres RLS is not enabled. The database role can read every tenant if a query forgets the predicate. Wallet and audience queries in the new module keep the predicate on the session account. Admin wallet credits target a slug only after the super-admin check.

## 6. Authentication and RBAC

`src/middleware.ts` checks that a session cookie exists for `/portal`, `/admin`, and private APIs. Role and tenant checks run in layouts and route handlers. CSRF uses the Origin header. Webhooks under `/api/webhooks/` are public and must authenticate themselves.

Known gaps that this work did not change: session and credential keys fall back to demo constants when env vars are unset; logout does not revoke the HMAC cookie on the server; several webhooks fail open when their secret is unset.

## 7. Subscription and billing

Plans Starter, Growth, Business, and Enterprise already live in `subscription_plans` with feature JSON. Prices are database rows. Razorpay checkout and webhooks already activate subscriptions. There was no prepaid communication wallet and no per-message price book.

`usage_records` already stores subscription metric counters. Message charges do not reuse that table.

## 8. Infrastructure

Deployment is a Next.js server. `scripts/migrate.mjs` applies `migrations/*.sql` when `DATABASE_URL` is set. Docker and Redis are not part of the running path. Provider secrets belong in environment variables, not in the client bundle.

## 9. Gaps found before implementation

| Gap | Notes |
|---|---|
| SMS and email dispatch | Audience rows were queued and never handed to a provider |
| Wallet | No ledger, reservation, or negative-balance guard |
| Message price book | No versioned provider, markup, and tax rows |
| Delivery webhooks | WhatsApp statuses updated conversations. SMS and email had no handler |
| WhatsApp signature | POST `/api/webhooks/whatsapp` did not check `X-Hub-Signature-256` |
| Queue | No Redis. Existing workers are SQL tables |
| Audience builder | CRM filters were not saved as segments |
| Embedded Signup | Dealer WABA onboarding is not implemented |

## 10. Security risks carried forward

- Demo seed passwords and demo encryption keys when production env vars are missing.
- Unsigned webhooks when the matching secret is unset. New MSG91, SES, and dispatch endpoints fail closed. The existing WhatsApp route still accepts unsigned posts unless `WHATSAPP_APP_SECRET` or `WHATSAPP_REQUIRE_SIGNATURE=1` is set.
- No RLS.
- In-memory rate limits do not span instances.

## 11. Performance risks

Campaign creation still inserts audience rows one by one. Dispatch batches at most 50 rows per call. A 10,000-recipient campaign needs repeated dispatcher calls. That is compatible with the current SQL worker, and it is not a measured 10,000-recipient benchmark.

## 12. Integration feasibility

| Provider | Fit |
|---|---|
| MSG91 | HTTP API can be called when `MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, and `MSG91_TEMPLATE_ID` exist. Without a DLT template id the live path refuses to send. |
| Amazon SES | No SES SDK is installed. Live sends return `ses_live_not_enabled` instead of a fake delivery. |
| Meta WhatsApp | Existing Cloud API stays the dealer-scoped sender. One shared number is not assumed. Embedded Signup is still an external dependency. |

## 13. Recommended architecture

Extend the current Next.js and SQL application.

- Keep leads as contacts.
- Keep `marketing_campaigns` and `campaign_audience`.
- Add a paise ledger, versioned `provider_pricing`, `campaign_messages`, and `message_events`.
- Put MSG91 and SES behind `sendSmsMessage` / `sendEmailMessage`. The campaign route does not call vendor URLs itself.
- Keep scheduling in SQL. Do not add BullMQ until Redis is part of deployment. A Redis queue would not run on the PGlite demo path.
- Do not turn on RLS until the application role and policies are designed. Enabling RLS as the table owner without policies would either do nothing or lock the app out.

## 14. Files reused

`src/lib/campaigns.ts`, `src/app/api/campaigns/route.ts`, `src/app/(portal)/portal/campaigns/page.tsx`, `src/components/campaigns/message-campaign-form.tsx`, `src/lib/whatsapp/*`, `src/lib/billing/*`, `src/lib/privacy/consent.ts`, `src/lib/db.ts`, `src/lib/session.ts`.

## 15. Files modified

Campaign API and portal UI, consent channel list, WhatsApp webhook signature check, admin billing page, `.env.example`, `package.json`.

## 16. New modules

`src/lib/communications/*`, `src/app/api/communications/*`, `src/app/api/admin/communications/*`, `src/app/api/webhooks/msg91`, `src/app/api/webhooks/ses`, `src/app/api/webhooks/communications-dispatch`, `migrations/021_communication_platform.sql`.

## Capability matrix

| Capability | Existing | Partial | Missing | Action |
|---|---|---|---|---|
| Multi-tenancy | Yes | | | Keep session `account_id`. RLS not added |
| Contacts | Yes | | | Keep `leads`. No second contact table |
| Campaigns | Yes | | | Extend status, cost, pause, duplicate |
| SMS | | Yes | | Mock adapter plus MSG91 HTTP client |
| WhatsApp | Yes | | | Keep Cloud API. Embedded Signup still missing |
| Email | | Yes | | Mock adapter. Live SES blocked |
| Templates | Yes | | | Keep `campaign_message_templates` and `wa_message_templates` |
| Scheduler | | Yes | | SQL dispatcher, quiet hours, expiry, pause |
| Wallet | | | Yes | Added in this change |
| Subscriptions | Yes | | | Left on the existing Razorpay plans |
| Webhooks | | Yes | | MSG91 and SES handlers added. WhatsApp signature is optional until the secret is set |
| Analytics | | Yes | | Counts come from `campaign_messages` and the ledger |
| Consent management | Yes | | | SMS and email now require channel consent |
| Automation | Yes | | | Existing engine remains. New journey planner does not send |

## Architectural deviations

- BullMQ and Redis were not added. The dispatcher is a SQL batch function.
- Postgres RLS was not enabled.
- Spec name `usage_records` already belongs to subscription metrics. Message charges use `communication_usage`.
- Spec name `contacts` remains `leads`.
- A full five-step wizard was not built. The existing campaign form now shows the estimate, quiet hours, and an explicit confirmation.
- Live MSG91, SES, and Meta Embedded Signup are not marked verified.
