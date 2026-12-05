# Sambhal — Property Dealer Operating System

Sambhal is a multi-tenant SaaS for Indian property dealers. Each dealer gets a branded public microsite, inventory CRM, WhatsApp inbox, site visits, quotations, QR posters, campaigns, automations, and a super-admin overview — from one Next.js app.

Schema names stay compatible with the broader Sambhal platform so production cutover can merge rather than rename.

| Surface | Path | Purpose |
|---|---|---|
| Marketing / landing | `/` | Product overview and demo entry |
| Dealer portal | `/portal/*` | Day-to-day dealer operations |
| Public microsite | `/site/[slug]/*` | Customer-facing dealer website |
| Super admin | `/admin` | Cross-dealer ops console |

**GitHub:** [Kumar-Adittya/sambhal](https://github.com/Kumar-Adittya/sambhal) (`main`)

---

## Table of contents

1. [Quick start](#quick-start)
2. [Product context](#product-context)
3. [Features](#features)
4. [Tech stack](#tech-stack)
5. [Repository map](#repository-map)
6. [Demo dealers (3 clients)](#demo-dealers-3-clients)
7. [Run locally](#run-locally)
8. [Environment & secrets](#environment--secrets)
9. [Database — Prisma & legacy SQL](#database--prisma--legacy-sql)
10. [Deployment](#deployment)
11. [Feature playbooks](#feature-playbooks)
12. [API overview](#api-overview)
13. [n8n workflows](#n8n-workflows)
14. [Security notes](#security-notes)
15. [Further docs](#further-docs)

---

## Quick start

### A. Explore without Postgres (PGlite demo)

```bash
git clone https://github.com/Kumar-Adittya/sambhal.git
cd sambhal
npm install
npm run dev
```

Open:

- Sign in → [http://127.0.0.1:3847/login](http://127.0.0.1:3847/login) (local PGlite auto-seeds dealer logins; passwords are not published — see local seed / `POST /api/demo/ensure-pilot` on localhost)
- Microsite → [http://127.0.0.1:3847/site/aura-estates](http://127.0.0.1:3847/site/aura-estates) (public, no login)

`npm run dev` unsets `DATABASE_URL` and uses in-memory **PGlite** with auto SQL migrations + demo seed.

### B. Postgres + Prisma (3 dummy clients)

```bash
cp .env.example .env
# set DATABASE_URL=postgresql://USER:PASS@HOST:5432/sambhal

npm install
npm run db:setup          # prisma migrate deploy + seed 3 clients
npm run build && npm start
```

See [Database — Prisma & legacy SQL](#database--prisma--legacy-sql) and [`prisma/README.md`](prisma/README.md).

---

## Product context

**Problem:** Dealers juggle inventory, WhatsApp, visits, quotations, and a weak online presence across tools.

**What Sambhal provides:**

- One account (`account_id`) per dealer — all data is tenant-scoped
- Public microsite that shares the same inventory as the portal
- Three seeded demo dealers (no secrets required to explore)
- Optional Postgres / Supabase / WhatsApp / n8n wiring for production

**Design principles:**

- Switching microsite templates never deletes inventory
- Manual listings are protected from sheet/CSV sync deactivation
- WhatsApp tokens stay server-side only
- Listings use search, filters, and pagination
- Automations, quotation styles, and QR posters are previewable before use
- **Auth:** dealer admins are locked to their `account_id`; super admin has no tenant and can preview dealers
- Public microsites stay open without login

---

## Features

### Portal modules

| Module | Route | What it does |
|---|---|---|
| Dashboard | `/portal` | KPIs, hot leads, upcoming visits/callbacks |
| Onboarding | `/portal/onboarding` | Resume-friendly wizard (profile, microsite, inventory) |
| Inventory | `/portal/properties` | CRUD listings; source = manual / sheet / csv |
| Portal Integrations | `/portal/integrations` | Phase 1 foundation: connect 99acres / Housing / Magicbricks / Justdial / NoBroker (demo or pending live). See `docs/PHASE1_PORTAL_INTEGRATIONS.md` |
| Distribution | `/portal/distribution` | Phase 2: multi-portal preview / publish / update / delist / retry / authorized export. See `docs/PHASE2_PORTAL_DISTRIBUTION.md` |
| Portal lead sync | `/api/webhooks/portals/[portal]` | Phase 3: centralized CRM ingest, assignment, analytics, async jobs. See `docs/PHASE3_PORTAL_WEBHOOKS.md` |
| Lead ingest fallback | `/api/portal/leads/ingest` | Authorized email/API/poll channel when portals lack webhooks |
| Portal analytics | `/portal/portal-analytics` | Phase 4: KPIs, ranked portal comparison, charts. See `docs/PHASE4_PORTAL_ANALYTICS.md` |
| Sync monitor | `/portal/sync-monitor` | Phase 4: connection health, job retry, webhook status |
| Portal onboarding | `/portal/integrations/onboarding` | Phase 5: credentials, capability review, feeds, activate (never fake Connected). See `docs/PRODUCTION_READINESS.md` |
| Leads CRM | `/portal/leads` | Pipeline, scoring, portal source filters, external IDs, duplicates |
| WhatsApp Inbox | `/portal/inbox` | Conversations + reply UI |
| Automations | `/portal/automations` | Standard rule catalog, explained executions |
| Site visits | `/portal/visits` | Color-coded calendar (40/60 layout), outcomes |
| Callbacks | `/portal/callbacks` | Callback queue and status |
| Quotations | `/portal/quotations` | Templates, inventory pick, WhatsApp, Excel/Word |
| Microsite studio | `/portal/microsite` | Template, color pickers, images, content, publish |
| Comparisons | `/portal/compare` | Shareable property comparison links |
| Brochures | `/portal/brochures` | Shareable brochure tokens |
| QR codes | `/portal/qr` | Kinds + poster templates, View, JPEG/PDF, scan tracking |
| Campaigns | `/portal/campaigns` | WhatsApp / Email / SMS templates, schedule + audience (CRM or CSV import), prepaid credits |
| Ads Manager | `/portal/ads` | Coming soon — Meta/Google ads workspace placeholder |
| Reports | `/portal/reports` | Overall KPIs + custom reports (all modules) with CSV/Excel extract |
| Settings | `/portal/settings` | Dealer profile / account settings |
| Super admin | `/admin` | Multi-dealer overview |

### Public microsite

| Route | Purpose |
|---|---|
| `/site/[slug]` | Home — Luxury / Marketplace / Professional |
| `/site/[slug]/search` | Search / filter listings |
| `/site/[slug]/property/[id]` | Property detail — images, specs, dealer, CTAs |
| `/site/[slug]/compare/[token]` | Public comparison |
| `/site/[slug]/brochure/[token]` | Public brochure |

CTAs: WhatsApp, schedule site visit, request callback, get quotation, enquiry form (consent required).

### QR system (kinds × templates)

**Kinds** (what the scan opens) — always-visible cards in Create QR:

| Kind | Opens |
|---|---|
| Property | One listing page with photos, price, CTAs |
| Microsite | Full dealer microsite home |
| Visiting card | Contact-card poster → microsite URL |

**Poster templates** (print layout) — preview with eye icon before choosing:

| Template | Best for |
|---|---|
| Classic flyer | Handouts / desks |
| Outdoor board | Gates / hoardings |
| Visiting card | Pocket networking cards |

Listing **View** → poster with property image + dealer/microsite details → download **JPEG** or **PDF**. Scans use `?qr=` and increment scan count.

### Cross-cutting

- Multi-tenant isolation via `account_id`
- Demo dealer switcher in the portal header
- List toolbars (search, filters, pagination)
- Lead scoring with explanation
- Website events (page views, QR scans, CTAs, form submits)
- Dual DB paths: **Prisma** (Postgres) or **PGlite / legacy SQL**

---

## Tech stack

| Layer | Choice |
|---|---|
| App | Next.js App Router, React 19, TypeScript |
| UI | Tailwind CSS + Radix / shadcn-style primitives |
| Local demo DB | **PGlite** when `DATABASE_URL` is unset |
| Production DB | **Postgres** via `DATABASE_URL` |
| ORM / migrate | **Prisma 5** (`prisma/`) for Postgres schema + seed |
| QR / exports | `qrcode`, `html2canvas`, `jspdf`, `xlsx`, `docx` |
| Automations | In-app rules + n8n JSON stubs |
| Charts | Recharts |

**Dev / prod port:** `3847`

---

## Repository map

```
├── prisma/
│   ├── schema.prisma              Prisma models (Postgres)
│   ├── seed.ts                    3 dummy clients
│   ├── migrations/                Prisma SQL migrations
│   └── README.md                  Prisma how-to
├── migrations/                    Legacy SQL (001–005) for PGlite / migrate.mjs
├── n8n/workflows/                 Importable n8n workflow JSON
├── docs/                          Architecture + phase reports
├── scripts/
│   ├── migrate.mjs                Legacy SQL apply when DATABASE_URL is set
│   └── seed.ts                    Legacy seed entry
├── cursor/                        Cursor Apps identity helpers
├── cursor-app.json                { "database": "postgres" }
├── .env.example                   DATABASE_URL template for Prisma
├── src/
│   ├── app/(portal)/portal/       Dealer portal
│   ├── app/(admin)/admin/         Super admin
│   ├── app/site/[slug]/           Public microsites
│   ├── app/api/                   REST handlers
│   ├── components/                Portal, microsite, QR, quotation UI
│   └── lib/                       DB, session, queries, seeds, templates
└── package.json
```

---

## Auth (dealer admin + super admin)

Matches architecture: session cookie → `portal_users` / `auth_sessions`; dealer mutations resolve `account_id` from the logged-in user.

| Role | Access | Tenant |
|---|---|---|
| `dealer_admin` | `/portal/*` | Locked to their account |
| `super_admin` | `/admin` + `/portal` | No tenant; may preview dealers via switcher |

- Login: `/login`
- Logout: header **Log out**
- Middleware redirects unauthenticated `/portal` and `/admin` to `/login`
- Public `/site/[slug]/*` stays open

### Local demo logins

Demo passwords are **not published** in this README. Local `npm run dev` (PGlite) seeds dealer and admin users automatically; use the emails for Aura / NestFind / Sharma / platform admin from the table below and the password values defined only in local seed code (`src/lib/seed.ts`). Staging and production-like hosts refuse demo bootstrap unless `ALLOW_DEMO_SEED=1` is explicitly set.

| Role | Email | Tenant |
|---|---|---|
| Dealer admin | `meera@auraestates.in` | Aura Estates |
| Dealer admin | `arjun@nestfind.in` | NestFind |
| Dealer admin | `rakesh@sharmaproperties.in` | Sharma Properties |
| Super admin | `admin@sambhalhub.in` | Platform |

Schema: `migrations/006_auth_sessions.sql` (`portal_users`, `auth_sessions`).

## Demo dealers (3 clients)

Same three clients are used by PGlite auto-seed and Prisma seed.

| Dealer | Slug | City | Microsite | Open |
|---|---|---|---|---|
| Aura Estates | `aura-estates` | Mumbai | Luxury | `/site/aura-estates` |
| NestFind Realty | `nestfind` | Pune | Marketplace | `/site/nestfind` |
| Sharma Properties | `sharma-properties` | Delhi | Professional | `/site/sharma-properties` |

Each seeded client includes: profile, WhatsApp config, published microsite, listings, a hot lead, visit, callback, WhatsApp message campaign, WA/Email/SMS templates, QR rows, and a **dealer_admin** login.

### Reports

| Tab | What you get |
|---|---|
| Overall | Cross-module KPIs (leads, inventory, visits, callbacks, quotations, campaigns, QR, WhatsApp, automations, brochures, comparisons, website events), funnel, lead trend, breakdowns; extract CSV/Excel |
| Custom | 16 report types — pick module, date range, run preview, extract CSV or Excel |

APIs: `GET /api/reports?type=…&from=&to=` · `GET /api/reports/export?type=…&format=csv|xlsx`

### Campaign messaging (mandatory fields)

| Action | Required |
|---|---|
| Template | Channel (WhatsApp / Email / SMS), name, body; **Email also needs subject** |
| Schedule campaign | Channel, name, body (or template), audience, schedule **or** send now; Email needs subject |
| Audience | At least one recipient from **system leads** (CRM) **or** CSV import (`name,phone,email`); phone required for WhatsApp/SMS, email required for Email |

Demo send marks audience as sent; scheduled campaigns stay `scheduled` until cancelled or processed.

Portal: `/login` → `/portal` · Admin: `/login` → `/admin`

---

## Run locally

### Requirements

- Node.js 20+
- npm
- Postgres only if using Prisma (`npm run db:setup`)

### Scripts

| Script | Command | Purpose |
|---|---|---|
| Dev (PGlite) | `npm run dev` | Next on **3847**, no `DATABASE_URL` |
| Dev (alias) | `npm run dev:safe` | Same as above |
| Build | `npm run build` | SQL migrate via `scripts/migrate.mjs` (if `DATABASE_URL`) + `next build` — used by Vercel |
| Postinstall | `npm run postinstall` | `prisma generate` (Vercel/CI) |
| Start | `npm start` | Serve on **3847** |
| Lint | `npm run lint` | ESLint |
| Legacy migrate | `npm run migrate` | Apply `migrations/*.sql` via `scripts/migrate.mjs` |
| Legacy seed | `npm run seed` | `tsx scripts/seed.ts` |
| Prisma generate | `npm run prisma:generate` | Regenerate Prisma Client |
| Prisma migrate (dev) | `npm run prisma:migrate` | `prisma migrate dev` |
| Prisma deploy | `npm run prisma:deploy` | `prisma migrate deploy` |
| Prisma seed | `npm run prisma:seed` | Seed / skip-existing 3 clients |
| Prisma Studio | `npm run prisma:studio` | Browse Postgres data |
| DB setup | `npm run db:setup` | `migrate deploy` + `db seed` |

### Local with Postgres + Prisma

```bash
cp .env.example .env
# DATABASE_URL="postgresql://postgres:postgres@localhost:5432/sambhal?schema=public"

npm install
npm run db:setup
npx prisma generate
npm run build
npm start
```

---

## Environment & secrets

Never paste secret values into chat, commits, or client bundles. Copy `.env.example` → `.env` for local Prisma only (`.env` is gitignored).

| Variable | Required | Where used |
|---|---|---|
| `DATABASE_URL` | Prisma / prod Postgres | Connection string; omit for PGlite demo |
| `DATABASE_URL_UNPOOLED` | Optional | Legacy migrate script if set |
| `WHATSAPP_ACCESS_TOKEN` | Optional | Legacy env fallback (prefer encrypted `wa_credentials`) |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Optional | Webhook verify fallback |
| `WHATSAPP_GRAPH_VERSION` | Optional | Graph API version (default `v21.0`) |
| `PORTAL_CREDENTIALS_KEY` | Optional | Encrypts portal + WhatsApp credentials |
| `RAZORPAY_KEY_ID` | Optional | Razorpay key (test/live); omit for demo billing |
| `RAZORPAY_KEY_SECRET` | Optional | Razorpay secret for orders/signatures |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | Razorpay webhook HMAC |
| `N8N_WEBHOOK_SECRET` | Optional | Verify n8n webhooks |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | Supabase client |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Public Supabase key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only Supabase admin |

**Demo:** no secrets needed.  
**Cursor Apps:** bind secrets in the platform Secrets UI — values never land in this repo.

---

## Database — Prisma & legacy SQL

### Option A — Prisma (recommended for real Postgres)

| Piece | Path |
|---|---|
| Schema | `prisma/schema.prisma` |
| Migrations | `prisma/migrations/` |
| Seed (3 clients) | `prisma/seed.ts` |
| Guide | [`prisma/README.md`](prisma/README.md) |

```bash
cp .env.example .env      # set DATABASE_URL
npm run db:setup          # deploy + seed
```

Models cover accounts, dealer profiles, microsite, listings, leads, visits, callbacks, QR codes (`template_id`: classic \| board \| card), campaigns, and related config.

> **Important:** Use **either** Prisma migrations **or** the legacy `migrations/*.sql` folder on a given empty database — table names overlap. Do not apply both.

### Option B — Legacy SQL + PGlite

Used automatically by `npm run dev` (PGlite) and optionally by `scripts/migrate.mjs` when `DATABASE_URL` is set on build.

| File | Contents |
|---|---|
| `001_foundation.sql` | Core + dealer + CRM + QR + campaigns |
| `002_compat_rpcs.sql` | Compatibility RPC stubs |
| `003_quotation_builder.sql` | Quotation fields / templates |
| `004_automation_explained.sql` | Automation explained logs |
| `005_qr_templates.sql` | QR `template_id` column |
| `006_auth_sessions.sql` | `portal_users` + `auth_sessions` (dealer_admin / super_admin) |
| `007_campaign_messaging.sql` | Message templates, schedule/status, audience table |

PGlite: cold start applies all SQL, then seeds if `accounts` is empty.  
Tenant key: `account_id`.

---

## Deployment

### A. Cursor Apps (recommended)

1. Commit and push to `main`.
2. Publish from the Cursor Apps / agent UI for this project folder.
3. Choose visibility: **private**, **team**, or **public**.
4. `cursor-app.json` requests Postgres; platform may set `DATABASE_URL` at build/runtime.
5. Prefer Prisma for that Postgres: run `npm run db:setup` once when `DATABASE_URL` is available (or add `prisma migrate deploy` to release).
6. Bind optional secrets in Cursor Secrets (never commit real `.env` values).
7. Open the live app from the Apps pill in Cursor (do not invent the URL).

Identity helpers for private/team apps live under `cursor/` — do not hand-edit the production identity file.

### B. Node host / VPS

```bash
npm ci
cp .env.example .env   # set DATABASE_URL + secrets
npm run db:setup       # Prisma migrate + 3 clients (or skip seed in prod)
npm run build
npm start              # :3847
```

Put TLS reverse proxy (Caddy / Nginx) in front.

### C. Vercel (current deploy target)

This project is set up for **Vercel** (`vercel.json` + `npm run build`).

1. Import GitHub repo `Kumar-Adittya/sambhal` (branch `main`).
2. Framework preset: **Next.js** (auto).
3. Add environment variables (Production + Preview):

| Variable | Required on Vercel | Notes |
|---|---|---|
| `DATABASE_URL` | **Yes** | Postgres (Vercel Postgres, Neon, Supabase, etc.). Serverless cannot use PGlite. Include `sslmode=require`. |
| `DATABASE_URL_UNPOOLED` | Recommended | Session/direct URI for build-time SQL migrations (not transaction pooler `:6543`). |
| `WHATSAPP_ACCESS_TOKEN` | Optional | WhatsApp API |
| `N8N_WEBHOOK_SECRET` | Optional | n8n webhooks |
| `NEXT_PUBLIC_SUPABASE_URL` / `ANON_KEY` | Optional | Only if using Supabase client |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only |
| `MIGRATE_STRICT` | Optional | Set `1` to fail the Vercel build when migrate cannot connect |
| `SKIP_DB_MIGRATE` | Optional | Set `1` to skip SQL migrate during build (frontend-only emergency deploys) |

4. Build command: `npm run build`  
   - `postinstall` → `prisma generate`  
   - build → `scripts/migrate.mjs` (full `migrations/*.sql`) when `DATABASE_URL` is set, then `next build`  
   - Migrate uses TLS + IPv4-first DNS. Connection/auth failures soft-continue so marketing can still deploy; SQL errors still fail the build.
5. Redeploy after setting env vars.
6. Demo data: on first request, empty DBs are seeded automatically (`ensureSeeded`).  
   Optional Prisma seed (subset schema tooling): `DATABASE_URL="…" npm run prisma:seed`
7. Open your Vercel URL from the Vercel dashboard → `/portal` and `/site/aura-estates`.

**Vercel notes**

- Always set `DATABASE_URL` — PGlite does not work on Vercel serverless.
- Production build applies the **full SQL** migrations the app needs. Use Prisma (`npm run db:setup`) when you intentionally manage a Prisma-first database separately.
- Port `3847` is local/Node only; Vercel provides its own HTTPS host.

### Post-deploy checklist

- [ ] Vercel build is green with `DATABASE_URL` set  
- [ ] SQL migrations applied during build  
- [ ] `/portal` loads (demo seed runs if DB was empty)  
- [ ] `/` marketing page loads  
- [ ] `/portal` shows dealer dashboard  
- [ ] `/site/aura-estates` (or your slug) published with brand colors  
- [ ] Microsite studio save updates live site  
- [ ] Create Property, Microsite, and Visiting card QR; View → JPEG/PDF  
- [ ] Quotation Excel/Word download works  
- [ ] Enquiry / WhatsApp CTA from microsite works  
- [ ] No secrets in client bundles  

### Rollback

Redeploy previous `main` commit. Prefer additive Prisma migrations — do not drop columns in hotfixes without a forward migration.

---

## Feature playbooks

### Microsite studio

**Portal → Microsite**

1. Choose template (Luxury / Marketplace / Professional) — inventory is never deleted.
2. Set primary & accent via **color pickers** or hex.
3. Upload logo/banners or paste image URLs.
4. Edit hero, about, why-choose-us, testimonials, contact, SEO, section toggles.
5. Publish → Preview live site (`/site/[slug]`).

### Quotations

**Portal → Quotations → New**

1. Pick template (eye icon previews style).
2. Select inventory property (prices auto-fill).
3. Enter WhatsApp / lead.
4. Save, or Save & open WhatsApp (`wa.me`).
5. Download **Excel** or **Word** from the quotation page.

### QR codes

**Portal → QR codes**

1. Pick **QR kind** card: Property, Microsite, or Visiting card (always visible).
2. Pick **poster template** (Classic / Outdoor board / Visiting card) — eye icon previews first.
3. Property kind requires a listing; microsite & visiting card target `/site/[slug]`.
4. Create → poster opens; or use **View** on any row.
5. Download **JPEG** or **PDF**.
6. Scan opens the target URL with `?qr=` (tracked).

### Automations

**Portal → Automations**

1. Standard rules install automatically.
2. Add more from the categorized template dropdown or create custom.
3. Open a rule for when-it-runs / what-it-does / sample message.
4. Expand an execution log for a step-by-step explained view.

### Site visits

**Portal → Site visits** — calendar (~40%) + list (~60%), color-coded states, hover visitor preview.

### Inventory & leads

Filters, search, pagination on listings. Lead detail shows score explanation and activity.

---

## API overview

Dealer APIs under `/api/*` use session `account_id`.

| Area | Examples |
|---|---|
| Session | `GET/POST /api/session` (demo dealer switch) |
| Microsite | `GET/PATCH /api/microsite` |
| Listings | `/api/listings`, `/api/listings/[id]` |
| Leads | `/api/leads`, `/api/leads/[id]` |
| Portal integrations | `/api/portal/integrations` |
| Portal distribution | `/api/portal/distribution` |
| Portal webhooks | `/api/webhooks/portals/{99acres,housing,magicbricks,justdial,nobroker}` |
| Portal lead ingest | `/api/portal/leads/ingest` |
| Inbox | `/api/inbox` |
| Visits / callbacks | `/api/visits`, `/api/callbacks` |
| Quotations | `/api/quotations`, `/api/quotations/[id]/export` |
| QR | `POST /api/qr`, `GET /api/qr/[id]` |
| CTA | `/api/cta` |
| Automations | `/api/automations` |
| n8n webhook | `/api/webhooks/n8n` |

---

## n8n workflows

Import from `n8n/workflows/`:

| File | Intent |
|---|---|
| `welcome-and-qualify.json` | New lead welcome / qualify |
| `lead-nurture.json` | Nurture sequences |
| `site-visit-reminders.json` | Visit reminders |
| `callback-reminders.json` | Callback reminders |
| `quotation-followup.json` | Quotation follow-ups |

Webhook: `/api/webhooks/n8n` · protect with `N8N_WEBHOOK_SECRET` when set.

---

## Security notes

- Resolve `account_id` from session — never trust a client-supplied tenant id alone.
- WhatsApp / service-role keys: server-only; never `NEXT_PUBLIC_*` for secrets.
- Microsite lead forms require consent.
- QR / brochure / compare links are shareable; treat scan analytics as operational data.
- Use parameterized SQL; avoid leaking one dealer’s data to another.

See `docs/ARCHITECTURE.md` §8 for the fuller assessment.

---

## Further docs

| Doc | Contents |
|---|---|
| [`prisma/README.md`](prisma/README.md) | Prisma migrate, seed, Studio |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Architecture, gaps, security, phases |
| [`docs/PHASE_REPORT.md`](docs/PHASE_REPORT.md) | Phase completion report (through Phase 6) |
| [`docs/WHATSAPP_INTEGRATION.md`](docs/WHATSAPP_INTEGRATION.md) | Meta Cloud API, webhooks, inbox |
| [`docs/AUTOMATION_ENGINE.md`](docs/AUTOMATION_ENGINE.md) | DB-backed automation jobs |
| [`docs/LEAD_FOLLOWUP_WORKFLOW.md`](docs/LEAD_FOLLOWUP_WORKFLOW.md) | Welcome, follow-ups, recommendations |
| [`docs/SAAS_SUBSCRIPTIONS.md`](docs/SAAS_SUBSCRIPTIONS.md) | SaaS plans, registration, onboarding |
| [`docs/BILLING_INTEGRATION.md`](docs/BILLING_INTEGRATION.md) | Razorpay checkout & webhooks |
| [`docs/PLAN_ENTITLEMENTS.md`](docs/PLAN_ENTITLEMENTS.md) | Feature limits & upgrade gates |
| [`docs/PHASE9_PRODUCTION_READINESS.md`](docs/PHASE9_PRODUCTION_READINESS.md) | Phase 9 / 9B / 9C readiness checklist |
| [`docs/PHASE9_FINAL_READINESS_REPORT.md`](docs/PHASE9_FINAL_READINESS_REPORT.md) | Phase 9C certification classifications & evidence |
| [`docs/DEALER_DEMO_GUIDE.md`](docs/DEALER_DEMO_GUIDE.md) | Pilot dealer walkthrough (Demo Realty) |
| [`docs/DEALER_PILOT_FEEDBACK.md`](docs/DEALER_PILOT_FEEDBACK.md) | Dealer feedback capture form |
| [`docs/PHASE9D_DEMO_READINESS_REPORT.md`](docs/PHASE9D_DEMO_READINESS_REPORT.md) | Phase 9D demo readiness evidence |
| [`docs/PHASE9B_SECURITY_AUDIT.md`](docs/PHASE9B_SECURITY_AUDIT.md) | Authz audit matrix & residual risks |
| [`docs/CSRF_PROTECTION.md`](docs/CSRF_PROTECTION.md) | CSRF Origin/Referer approach |
| [`docs/POSTGRES_RLS_ASSESSMENT.md`](docs/POSTGRES_RLS_ASSESSMENT.md) | RLS deferred — plan & risks |
| [`docs/DISTRIBUTED_RATE_LIMITING.md`](docs/DISTRIBUTED_RATE_LIMITING.md) | Multi-instance rate-limit readiness |
| [`docs/DATABASE_BACKUP_AND_RESTORE.md`](docs/DATABASE_BACKUP_AND_RESTORE.md) | Postgres backup / restore / PITR |
| [`docs/PRODUCTION_MONITORING.md`](docs/PRODUCTION_MONITORING.md) | Logging, health, rate-limit limits |
| [`docs/PERFORMANCE_BASELINE.md`](docs/PERFORMANCE_BASELINE.md) | Local perf harness |
| [`docs/DPDP_OPERATIONAL_PLAYBOOK.md`](docs/DPDP_OPERATIONAL_PLAYBOOK.md) | DSAR / erasure ops |
| [`AGENTS.md`](AGENTS.md) | Agent / Git push policy |
| [`.env.example`](.env.example) | Env template for Postgres / Prisma |
