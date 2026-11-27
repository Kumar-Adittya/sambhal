# Sambhal — Property Dealer Operating System

Sambhal helps property dealers launch a professional microsite, manage inventory, capture leads, run a WhatsApp inbox, schedule site visits, send quotations, and automate follow-ups from one dashboard.

## What’s included

- Dealer onboarding wizard (resume-friendly)
- Premium dealer portal with KPI dashboard
- Three distinct microsite templates (Luxury, Marketplace, Professional)
- Property inventory with manual/sheet/csv source tracking
- Lead CRM + automatic lead scoring
- WhatsApp inbox + automation rules (n8n workflow JSON in repo)
- Site visits, callbacks, quotations
- Property comparison, brochures, QR codes, campaigns, reports
- Super-admin overview

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Postgres via `DATABASE_URL` (Cursor Apps) or local **PGlite** demo DB
- Schema in `migrations/` (compatible with existing Sambhal table/RPC names)
- n8n workflow exports in `n8n/workflows/`

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:3847](http://127.0.0.1:3847).

### Quotations

In **Portal → Quotations → New quotation**:

1. Choose a standard template (Professional, Luxury, Simple, Site Visit, Buy Offer).
2. Select a property from inventory — price fields auto-fill.
3. Enter any WhatsApp number (or pick a lead).
4. Fill template fields, then **Save** or **Save & send on WhatsApp** (opens `wa.me`).
5. On the quotation page, download **Excel** (`.xlsx`) or **Word** (`.docx`).

Demo dealers (switch from the portal header):

| Dealer | Microsite | Template |
|---|---|---|
| Aura Estates | `/site/aura-estates` | Luxury |
| NestFind Realty | `/site/nestfind` | Marketplace |
| Sharma Properties | `/site/sharma-properties` | Professional |

## Demo vs production data

- **This environment / local:** sample data seeded into PGlite automatically.
- **Published Cursor app with Postgres:** migrations apply on build; seed runs when the DB is empty.
- **Production Supabase:** bind `DATABASE_URL` / Supabase secrets. WhatsApp tokens belong in server secrets / Vault — never in client code.

Optional secrets (bind in Cursor, do not paste into chat):

- `WHATSAPP_ACCESS_TOKEN`
- `N8N_WEBHOOK_SECRET`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only)

## Architecture notes

See `docs/ARCHITECTURE.md` for the inspection findings, gap analysis, migration plan, and security notes.

Existing Sambhal portal/Supabase/n8n Cloud projects were **not reachable** from this New Project session, so this repo implements a compatible greenfield platform with demo data and importable n8n JSON.
