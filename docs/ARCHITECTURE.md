# Sambhal Platform — Architecture Analysis

## 1. Current architecture analysis

### What was inspectable from this environment

| Surface | Status |
|---|---|
| This workspace (new Origin project) | Empty root commit — greenfield build |
| Origin: `Whatsappbulkcampaignssystem` | Empty repository |
| Marketing site `sambhalhub.in` | Live marketing site for WhatsApp/AI automation; property dealers marked **Coming soon** |
| Dealer portal `sambhal-portal.vercel.app` | Not accessible from this agent (no repo credentials / source) |
| Supabase project `sambhal` | No service credentials in this environment |
| n8n Cloud workflows | Not exportable without n8n credentials |
| Existing RPCs (`get_context`, `save_turn`, `sync_listings`, `enforce_job_limit`) | Documented in product brief; source not available here |

### Inferred existing stack (from product brief + marketing site)

- Multi-tenant WhatsApp automation core already exists for other verticals
- Tables: `accounts`, `account_wa`, `account_config`, `jobs`, `usage_caps`, `listings`, `account_sheets`, `conversations`, `visits`, `events`, `hours_log`, `alerts_sent`, `system_errors`, `outreach_dealers`, `outreach_messages`
- Portal was intended as a thin dealer console; microsite + full CRM are net-new for property dealers

### Decision for this build

Because the existing portal/schema/source is **not reachable** from this New Project session, we:

1. Implement a **compatible schema** that reuses the named core tables and extends them for property-dealer modules.
2. Run locally / on Cursor Apps with **PGlite** (demo) or **Postgres** (`DATABASE_URL`) without requiring live Supabase credentials.
3. Provide a **Supabase adapter path** (`src/lib/supabase.ts`) for production wiring when secrets are bound.
4. Version-control **n8n workflow JSON stubs** under `n8n/workflows/` so Cloud workflows can be imported without inventing a parallel automation runtime.

---

## 2. Feature gap analysis

| Module | Existing (inferred) | Gap / this build |
|---|---|---|
| WhatsApp assistant | Demo / vertical jobs | Property matching, handover, inbox UI |
| Listings sync | Sheets → `listings` | Manual source protection, CRUD UI, microsite |
| Visits | Partial | Outcomes, calendar, double-book prevention |
| Dealer microsite | None | 3 templates + builder |
| CRM / leads | Weak / none | Full pipeline + scoring |
| Quotations | WhatsApp PDF demo | Templates, tracking, follow-ups |
| Campaigns / QR / brochures / comparison | None | New |
| Super admin | Limited | Full dealer ops console |
| Onboarding | Manual setup | 6-step wizard with resume |

Documented risks addressed in schema/API:

1. WhatsApp tokens → vault-style `wa_credentials` (server-only; never sent to client)
2. `listings.source` + sync RPC that never deactivates `manual` rows
3. Visit `outcome` column
4. Outreach throttle + opt-out fields
5. Dealer `product_name` / brand fields
6. Estimated automation cost fields on usage

---

## 3. Proposed application architecture

```
┌─────────────────┐   ┌──────────────────┐   ┌────────────────────┐
│ Marketing site  │   │ Dealer portal    │   │ Public microsites  │
│ /               │   │ /portal/*        │   │ /site/[slug]/*     │
└────────┬────────┘   └────────┬─────────┘   └─────────┬──────────┘
         │                     │                       │
         └──────────────┬──────┴───────────────────────┘
                        ▼
              Next.js App Router (API routes)
                        │
         ┌──────────────┼──────────────┐
         ▼              ▼              ▼
   Postgres/PGlite   WhatsApp API    n8n webhooks
   (account_id RLS)  (server only)   (signed)
```

- **Portal** and **microsites** share data, not visual identity.
- All mutating dealer APIs require session `account_id`.
- Public microsite APIs are read-only except lead/CTA forms (rate-limited + consent).

---

## 4. Database migration plan

| Migration | Purpose |
|---|---|
| `001_foundation.sql` | Core + property-dealer extension tables |
| Future | Supabase RLS policies when projecting into production Supabase |

Compatibility: table names from the brief are created here so production cutover can merge rather than rename.

---

## 5. Folder structure

```
src/app/(portal)/portal/...   dealer dashboard modules
src/app/site/[slug]/...       public microsites
src/app/(admin)/admin/...     super admin
src/app/api/...               REST handlers
src/components/ui             shadcn primitives
src/components/portal         dashboard widgets
src/components/microsite      three templates
src/lib                       db, seed, scoring, whatsapp
migrations/                   SQL
n8n/workflows/                exported workflow JSON
docs/                         architecture & phase reports
```

---

## 6. API / RPC requirements

| RPC / route | Role |
|---|---|
| `get_context` / `save_turn` | WhatsApp turn memory (compat stubs) |
| `sync_listings` | Sheet sync; skips deactivating `source=manual` |
| `POST /api/leads` | Public + portal lead capture |
| `POST /api/cta` | CTA click tracking |
| `POST /api/quotations/[id]/pdf` | PDF generation |
| `POST /api/webhooks/whatsapp` | Signature-verified inbound |
| `POST /api/webhooks/n8n` | Automation callbacks |

---

## 7. n8n workflow specifications

Versioned under `n8n/workflows/`:

- `welcome-and-qualify.json`
- `site-visit-reminders.json`
- `quotation-followup.json`
- `lead-nurture.json`
- `callback-reminders.json`

Each expects signed webhook payloads with `account_id`, template name, and consent flags.

---

## 8. Security assessment

- No service-role keys in client bundles
- WhatsApp tokens only in server env / `wa_credentials` (encrypted-at-rest column for future Vault)
- Parameterized SQL only
- Demo mode clearly labeled; sample data only until Supabase secrets are bound
- Public forms require consent checkbox + honeypot
- Account isolation via `account_id` on every dealer row
- Portal auth: `dealer_admin` (bound to `account_id`) and `super_admin` (no tenant); session cookie `sambhal_session` → `auth_sessions` / `portal_users`; public microsites remain unauthenticated

---

## 9. Phased development plan

Shipped in this repository as a continuous implementation of Phases 1–7 with demo seed data so every module is exercisable without external credentials.

---

## 10. Multi-portal distribution & lead sync

| Surface | Path |
|---|---|
| Integrations dashboard | `/portal/integrations` |
| Distribution dashboard | `/portal/distribution` |
| Portal webhooks | `/api/webhooks/portals/{99acres,housing,magicbricks,justdial,nobroker}` |
| Lead ingest fallback | `/api/portal/leads/ingest` (`webhook` / `email` / `api`) |
| Adapters + ingest | `src/lib/integrations/portals/` (`lead-ingest.ts`) |

Strategies: authorized REST, XML feed, CSV export, manual workflow. Demo adapters never report live **Published**.

Additive tables (both PGlite `migrations/008_*.sql` and Prisma `20261130120000_portal_integrations`):
`portal_accounts`, `portal_integrations`, `portal_listings`, `portal_sync_logs`, `portal_webhook_events`, `portal_audit_logs` (+ `leads.external_lead_id`, `leads.portal_listing_id`).

### Breaking-change / regression risks (must verify before merge)

1. **Three demo dealers must keep working** — `aura-estates`, `nestfind`, `sharma-properties` logins, inventory, leads, and microsites. Portal seed is additive via `ensurePortalIntegrations()` and must not wipe dealer data.
2. **Cross-tenant isolation** — Aura Estates listings must never appear in NestFind inventory or NestFind portal integrations / portal_listings. All portal APIs derive `account_id` from session; listing lookups always include `account_id`; webhook ingest resolves tenant via verified UUID, slug, or a *unique* external listing match (ambiguous matches fail closed).
3. **Microsite continuity** — `/site/[slug]` URLs, QR links, and enquiry forms must keep working. Attribution uses optional `src` / `utm_source` / `qr` query params only; slugs and routes are unchanged.
4. **Dual migration paths** — never apply Prisma migrations and `migrations/*.sql` together on an empty DB. Prefer one path per database.
5. **No fake live publications** — Demo Mode → `demo_simulated`; live without partner confirmation → pending, never `published`.
