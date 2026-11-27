# Sambhal — Property Dealer Operating System

Sambhal is a multi-tenant SaaS for Indian property dealers. Each dealer gets a branded public microsite, inventory CRM, WhatsApp inbox, site visits, quotations, QR posters, campaigns, automations, and a super-admin overview — from one Next.js app.

This repository is the greenfield implementation of that product. Schema names and RPCs are kept compatible with the broader Sambhal platform so production cutover can merge rather than rename.

| Surface | Path | Purpose |
|---|---|---|
| Marketing / landing | `/` | Product overview and demo entry |
| Dealer portal | `/portal/*` | Day-to-day dealer operations |
| Public microsite | `/site/[slug]/*` | Customer-facing dealer website |
| Super admin | `/admin` | Cross-dealer ops console |

**Canonical Git remote:** `https://github.com/Kumar-Adittya/sambhal.git` (`main`)

---

## Table of contents

1. [Product context](#product-context)
2. [Features (complete map)](#features-complete-map)
3. [Tech stack](#tech-stack)
4. [Repository map](#repository-map)
5. [Demo dealers](#demo-dealers)
6. [Run locally](#run-locally)
7. [Environment & secrets](#environment--secrets)
8. [Database & migrations](#database--migrations)
9. [Deployment](#deployment)
10. [Feature playbooks](#feature-playbooks)
11. [API overview](#api-overview)
12. [n8n workflows](#n8n-workflows)
13. [Security notes](#security-notes)
14. [Further docs](#further-docs)

---

## Product context

**Problem:** Property dealers need a professional online presence, inventory control, lead follow-up, WhatsApp conversations, site-visit scheduling, and quotations — usually spread across tools.

**What Sambhal provides:**

- One account (`account_id`) per dealer — all data is tenant-scoped
- Public microsite that shares inventory with the portal (same listings, different UI)
- Demo mode with three seeded dealers (no secrets required to explore)
- Optional production wiring to Postgres / Supabase and WhatsApp / n8n secrets

**Design principles baked into this codebase:**

- Switching microsite templates never deletes inventory
- Manual listings are protected from sheet/CSV sync deactivation
- WhatsApp tokens stay server-side only
- Portal listings use search + filters + pagination
- Automations and QR/quotation templates are previewable before use

---

## Features (complete map)

### Portal modules

| Module | Route | What it does |
|---|---|---|
| Dashboard | `/portal` | KPIs, hot leads, upcoming visits/callbacks |
| Onboarding | `/portal/onboarding` | Resume-friendly wizard (profile, microsite, inventory) |
| Inventory | `/portal/properties` | CRUD listings; source = manual / sheet / csv |
| Leads CRM | `/portal/leads` | Pipeline, scoring (hot/warm/cold), activity |
| WhatsApp Inbox | `/portal/inbox` | Conversations + reply UI |
| Automations | `/portal/automations` | Standard rule catalog, explained executions |
| Site visits | `/portal/visits` | Color-coded calendar (40/60 layout), outcomes |
| Callbacks | `/portal/callbacks` | Callback queue and status |
| Quotations | `/portal/quotations` | Templates, inventory pick, WhatsApp, Excel/Word |
| Microsite studio | `/portal/microsite` | Template, colors, images, content, publish |
| Comparisons | `/portal/compare` | Shareable property comparison links |
| Brochures | `/portal/brochures` | Shareable brochure tokens |
| QR codes | `/portal/qr` | 3 poster templates, View, JPEG/PDF, scan tracking |
| Campaigns | `/portal/campaigns` | UTM / campaign spend and events |
| Reports | `/portal/reports` | Charts and website event breakdowns |
| Settings | `/portal/settings` | Dealer profile / account settings |
| Super admin | `/admin` | Multi-dealer overview |

### Public microsite

| Route | Purpose |
|---|---|
| `/site/[slug]` | Home (Luxury / Marketplace / Professional templates) |
| `/site/[slug]/search` | Search / filter listings |
| `/site/[slug]/property/[id]` | Property detail — images, specs, dealer, CTAs |
| `/site/[slug]/compare/[token]` | Public comparison |
| `/site/[slug]/brochure/[token]` | Public brochure |

CTAs on microsites: WhatsApp chat, schedule site visit, request callback, get quotation, enquiry form (with consent).

### Cross-cutting capabilities

- **Multi-tenant isolation** via `account_id` on every dealer-owned row
- **Demo dealer switcher** in the portal header
- **List toolbars** — search, filters, pagination on listings
- **Lead scoring** with explanation on lead detail
- **Website events** — page views, QR scans, CTAs, form submits
- **Compatible SQL migrations** under `migrations/`

---

## Tech stack

| Layer | Choice |
|---|---|
| App | Next.js App Router, React 19, TypeScript |
| UI | Tailwind CSS + Radix / shadcn-style primitives |
| Local DB | **PGlite** (in-memory) when `DATABASE_URL` is unset |
| Production DB | Postgres via `DATABASE_URL` (`cursor-app.json` requests Postgres on Cursor Apps) |
| QR / exports | `qrcode`, `html2canvas`, `jspdf`, `xlsx`, `docx` |
| Automations | In-app rule engine + importable n8n JSON stubs |
| Charts | Recharts |

**Dev port:** `3847` (avoids clashing with 3000 / 5173).

---

## Repository map

```
├── migrations/           SQL schema (001–005), applied on boot (PGlite) or build (Postgres)
├── n8n/workflows/        Importable n8n workflow JSON
├── docs/                 Architecture + phase reports
├── scripts/
│   ├── migrate.mjs       Apply migrations when DATABASE_URL is set
│   └── seed.ts           Demo seed entry (also auto-runs when DB empty)
├── cursor/               Cursor Apps identity helpers (published private/team apps)
├── cursor-app.json       { "database": "postgres" }
├── src/
│   ├── app/
│   │   ├── (portal)/portal/   Dealer portal pages
│   │   ├── (admin)/admin/     Super admin
│   │   ├── site/[slug]/       Public microsites
│   │   └── api/               REST handlers
│   ├── components/            Portal, microsite, QR, quotation UI
│   └── lib/                   DB, session, queries, seeds, templates
└── package.json
```

---

## Demo dealers

Switch dealers from the portal header. Sample inventory, leads, visits, QR codes, and microsite content are seeded automatically.

| Dealer | Slug | Microsite template | Open |
|---|---|---|---|
| Aura Estates | `aura-estates` | Luxury | `/site/aura-estates` |
| NestFind Realty | `nestfind` | Marketplace | `/site/nestfind` |
| Sharma Properties | `sharma-properties` | Professional | `/site/sharma-properties` |

Portal entry: `/portal`  
Admin: `/admin`

---

## Run locally

### Requirements

- Node.js 20+ recommended
- npm

### Install & develop

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:3847](http://127.0.0.1:3847).

`npm run dev` unsets `DATABASE_URL` so the app uses **PGlite** with auto-migrations + demo seed. No Postgres install required for local exploration.

### Other scripts

| Script | Command | Purpose |
|---|---|---|
| Dev (safe / PGlite) | `npm run dev` or `npm run dev:safe` | Next on port 3847 without `DATABASE_URL` |
| Production build | `npm run build` | `next build` + migrate when `DATABASE_URL` is set |
| Start | `npm start` | Serve built app on 3847 |
| Migrate only | `npm run migrate` | Apply `migrations/*.sql` to Postgres |
| Lint | `npm run lint` | ESLint |
| Seed | `npm run seed` | Re-run demo seed (when wired to DB) |

### Local with real Postgres (optional)

```bash
export DATABASE_URL="postgres://USER:PASS@HOST:5432/DB"
npm run migrate
npm run build
npm start
```

If the database is empty, seed runs on first request via `ensureSeeded()`.

---

## Environment & secrets

Never paste secret values into chat, commits, or client code.

| Variable | Required | Where used |
|---|---|---|
| `DATABASE_URL` | Prod / Cursor Apps | Postgres connection; omit locally for PGlite |
| `DATABASE_URL_UNPOOLED` | Optional | Used by migrate script if set |
| `WHATSAPP_ACCESS_TOKEN` | Optional | Server WhatsApp API calls |
| `N8N_WEBHOOK_SECRET` | Optional | Verify n8n webhook signatures |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional | Supabase client wiring |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Public Supabase key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only Supabase admin |

**Local / demo:** works with sample data and no secrets.  
**Cursor Apps:** bind secrets in the publish / Secrets UI; declare names with the platform bind flow — values never land in this VM.

---

## Database & migrations

### Option A — Prisma (Postgres, recommended for real DB + dummy clients)

Schema: `prisma/schema.prisma` · Migrations: `prisma/migrations/` · Seed: `prisma/seed.ts`

```bash
cp .env.example .env   # set DATABASE_URL to your Postgres
npm install
npm run db:setup       # prisma migrate deploy + seed 3 dummy clients
```

| Script | Purpose |
|---|---|
| `npm run prisma:migrate` | `prisma migrate dev` (create/apply in development) |
| `npm run prisma:deploy` | `prisma migrate deploy` (CI / production) |
| `npm run prisma:seed` | Seed 3 demo clients (skips existing slugs) |
| `npm run prisma:studio` | Open Prisma Studio |
| `npm run db:setup` | Deploy migrations + seed |

**Dummy clients (Prisma seed):**

| Slug | Business | City | Template |
|---|---|---|---|
| `aura-estates` | Aura Estates | Mumbai | Luxury |
| `nestfind` | NestFind Realty | Pune | Marketplace |
| `sharma-properties` | Sharma Properties | Delhi | Professional |

Each gets profile, WhatsApp config, published microsite, 3 listings, lead, visit, callback, campaign, and Property / Microsite / Visiting card QR codes.

Details: [`prisma/README.md`](prisma/README.md)

> Use **either** Prisma migrations **or** the legacy SQL folder on a given database — table names overlap. Do not run both on an empty DB.

### Option B — Legacy SQL + PGlite / migrate.mjs

Migrations run in filename order under `migrations/`:

| File | Contents |
|---|---|
| `001_foundation.sql` | Accounts, profiles, listings, leads, visits, microsite, QR, campaigns, events, … |
| `002_compat_rpcs.sql` | Compatibility RPC stubs |
| `003_quotation_builder.sql` | Quotation builder fields / tables |
| `004_automation_explained.sql` | Automation catalog / explained execution support |
| `005_qr_templates.sql` | `property_qr_codes.template_id` (`classic` \| `board` \| `card`) |

**PGlite:** every cold start applies all SQL files, then seeds if `accounts` is empty.  
**Postgres (legacy):** `scripts/migrate.mjs` records applied files in `schema_migrations` (on `npm run build` / `npm run migrate`).

Tenant key for almost all dealer data: `account_id`.

---

## Deployment

### A. Cursor Apps (recommended for this project)

1. Ensure the app builds and runs locally (`npm run build` with or without `DATABASE_URL`).
2. Commit and push to `main` (this repo already tracks GitHub).
3. Use **Publish** from the Cursor agent / Apps UI for this project folder.
4. Choose visibility: **private**, **team**, or **public**.
5. `cursor-app.json` requests Postgres (`"database": "postgres"`). When enabled for the account, the platform sets `DATABASE_URL` at build/runtime; migrations run in the build script.
6. For Prisma on that Postgres (optional): after `DATABASE_URL` is available, run `npm run db:setup` once (migrate + 3 dummy clients), or wire `prisma migrate deploy` into your release job.
7. Bind optional secrets (`WHATSAPP_ACCESS_TOKEN`, Supabase keys, `N8N_WEBHOOK_SECRET`) in Cursor Secrets — do not commit `.env` files with real values.
8. After publish, open the app URL from the Apps pill in Cursor (do not invent the URL).

Identity for private/team apps lives under `cursor/identity.ts` (generated/managed — do not hand-edit the production identity helper).

### B. Node host / VPS / Docker-style

```bash
npm ci
export DATABASE_URL="postgres://…"
npm run build          # next build + migrate
npm start              # listens on 3847
```

Put a reverse proxy (Caddy / Nginx) in front with TLS. Point the public host at the Node process. Set secrets in the process environment.

### C. Vercel / similar Next hosts

1. Connect the GitHub repo `Kumar-Adittya/sambhal`.
2. Set env: `DATABASE_URL` (and optional WhatsApp / Supabase / n8n secrets).
3. Build command: `npm run build`
4. Start / output: standard Next.js.
5. Ensure the Postgres provider allows the host’s egress IPs.
6. After first deploy, hit `/portal` once so empty-DB seed can run (or run seed in a one-off job).

### Post-deploy checklist

- [ ] `/` marketing page loads  
- [ ] `/portal` shows demo or real dealer dashboard  
- [ ] `/site/aura-estates` (or your slug) is published and branded  
- [ ] Create a test lead / enquiry from the microsite  
- [ ] Quotation Excel/Word download works  
- [ ] QR View → JPEG/PDF download works; scan opens `?qr=` URL  
- [ ] Secrets bound only where needed; no tokens in browser bundles  

### Rollback

Redeploy the previous Git commit on `main`. Migrations are additive — do not drop columns in hotfixes without a forward migration.

---

## Feature playbooks

### Microsite studio

**Portal → Microsite**

1. Choose template (Luxury / Marketplace / Professional). Inventory is never deleted on switch.
2. Set **primary** and **accent** with color pickers or hex.
3. Upload logo/banners or paste image URLs.
4. Edit hero, about, why-choose-us, testimonials, contact, SEO, section toggles.
5. Publish → **Preview live site** (`/site/[slug]`).

### Quotations

**Portal → Quotations → New**

1. Pick a template (Professional, Luxury, Simple, Site Visit, Buy Offer) — eye icon previews style.
2. Select inventory property (prices auto-fill).
3. Enter WhatsApp / lead.
4. Save, or Save & open WhatsApp (`wa.me`).
5. Download **Excel** or **Word** from the quotation detail page.

### QR codes

**Portal → QR codes**

1. Preview **Classic flyer**, **Outdoor board**, or **Visiting card** (eye icon) before choosing.
2. Kind: property / microsite / visiting card.
3. **View** on any row → poster with property image + dealer/microsite details.
4. Download **JPEG** or **PDF**.
5. Scanned URL opens the microsite/property page with `?qr=` (scan count increments).

### Automations

**Portal → Automations**

1. Standard rules install automatically (leads, WhatsApp, visits, callbacks, quotations, inventory, campaigns, scoring).
2. Add more from the categorized template dropdown or create custom.
3. Open a rule for when-it-runs / what-it-does / sample message.
4. Expand an execution log for a step-by-step explained view.

### Site visits

**Portal → Site visits**

- Split layout: calendar (~40%) + list/detail (~60%).
- Color-coded visit states; hover shows visitor preview.

### Inventory & leads

- Inventory supports filters, search, pagination; detail/edit for individual listings.
- Leads show score labels; detail page explains score and activity timeline.

---

## API overview

Dealer-scoped APIs live under `/api/*` and use the demo/session account context.

| Area | Examples |
|---|---|
| Session | `GET/POST /api/session` (demo dealer switch) |
| Microsite | `GET/PATCH /api/microsite` |
| Listings | `/api/listings`, `/api/listings/[id]` |
| Leads | `/api/leads`, `/api/leads/[id]` |
| Inbox | `/api/inbox` |
| Visits / callbacks | `/api/visits`, `/api/callbacks` |
| Quotations | `/api/quotations`, `/api/quotations/[id]/export` |
| QR | `POST /api/qr`, `GET /api/qr/[id]` |
| CTA / public events | `/api/cta` |
| Automations | `/api/automations` |
| n8n webhook | `/api/webhooks/n8n` |

Public microsite pages are server-rendered; lead/CTA posts go through API routes with consent fields.

---

## n8n workflows

Import JSON from `n8n/workflows/` into n8n Cloud or self-hosted:

| File | Intent |
|---|---|
| `welcome-and-qualify.json` | New lead welcome / qualify |
| `lead-nurture.json` | Nurture sequences |
| `site-visit-reminders.json` | Visit reminders |
| `callback-reminders.json` | Callback reminders |
| `quotation-followup.json` | Quotation follow-ups |

Point webhooks at `/api/webhooks/n8n` and protect with `N8N_WEBHOOK_SECRET` when configured.

---

## Security notes

- Tenant isolation: mutations resolve `account_id` from session — never trust a client-supplied tenant id alone.
- WhatsApp / service-role keys: server-only; never `NEXT_PUBLIC_*` for secrets.
- Microsite lead forms require consent checkbox.
- QR and brochure/compare links use tokens/paths suitable for sharing; treat scan analytics as operational, not PII stores.
- For Cursor Apps publish: avoid hardcoded secrets, SQLi (use parameterized SQL), and leaking one dealer’s data to another.

See `docs/ARCHITECTURE.md` §8 for the fuller security assessment.

---

## Further docs

| Doc | Contents |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Inspection findings, gap analysis, architecture, migrations, security, phases |
| [`docs/PHASE_REPORT.md`](docs/PHASE_REPORT.md) | What shipped in the initial build phases |
| [`AGENTS.md`](AGENTS.md) | Agent/Git push policy for this repo |

---

## Quick start (cheat sheet)

```bash
git clone https://github.com/Kumar-Adittya/sambhal.git
cd sambhal
npm install
npm run dev
# → http://127.0.0.1:3847/portal
# → http://127.0.0.1:3847/site/aura-estates
```

Deploy: push `main` → Publish on Cursor Apps (Postgres via `cursor-app.json`) **or** set `DATABASE_URL` and run `npm run build && npm start` on any Node host.
