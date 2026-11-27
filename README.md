# Sambhal — Property Dealer Operating System

Sambhal helps property dealers launch a professional microsite, manage inventory, capture leads, run a WhatsApp inbox, schedule site visits, send quotations, and automate follow-ups from one dashboard.

## What’s included

- Dealer onboarding wizard (resume-friendly)
- Premium dealer portal with KPI dashboard
- Three distinct microsite templates (Luxury, Marketplace, Professional)
- Microsite studio: color pickers, logo/banner uploads, and editable public content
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

### QR codes

In **Portal → QR codes**:

1. Preview any of the **3 poster templates** (Classic flyer, Outdoor board, Visiting card) with the eye icon before choosing.
2. Pick kind (property / microsite / visiting card) and create the code.
3. Use **View** on any row to see the poster with property image and microsite dealer details.
4. Download **JPEG** or **PDF** from the view dialog.
5. Scanning the QR opens the property/microsite URL (`?qr=` tracked) with full images and dealer contact.

### Microsite studio

In **Portal → Microsite**:

1. Pick a template (Luxury / Marketplace / Professional) — inventory is never deleted when you switch.
2. Set **primary** and **accent** colors with the color pickers (or paste hex).
3. Upload a logo and banner images, or paste image URLs.
4. Edit hero, about, why-choose-us bullets, testimonials, contact, SEO, and which sections are shown.
5. Toggle **Published**, save, then open **Preview live site**.

### Automations

In **Portal → Automations**:

1. All standard rules install automatically (leads, WhatsApp, visits, callbacks, quotations, inventory, campaigns, scoring, conversion).
2. Add more from the **Rule template** dropdown (grouped by category) or create a custom rule.
3. Click a rule for an explained view (when it runs, what it does, steps, sample message).
4. Expand any execution log for a step-by-step explained view of that run.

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
