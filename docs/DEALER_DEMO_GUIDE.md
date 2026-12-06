# Dealer demonstration guide (Phase 9D)

Walkthrough for showing Sambhal to real-estate property dealers **before** Phase 10 production deploy. Uses an isolated fictional tenant — not production dealer data.

## Demo account setup

```bash
# Against local/staging Postgres (never production without ops approval)
DATABASE_URL=postgresql://… npm run demo:pilot:reset   # wipe+recreate demo-realty only
# or create if missing:
DATABASE_URL=postgresql://… npm run demo:pilot

# Start app (example port used in verification)
DATABASE_URL=postgresql://… npx next dev -p 3851 -H 127.0.0.1
```

Safe reset: only deletes `accounts.slug = 'demo-realty'` when `is_demo = true`. Refuses non-demo accounts. Set `ALLOW_DEMO_PILOT_RESET=false` to disable resets.

## Credentials (demo only)

| Role | Email |
|---|---|
| Pilot dealer | Value of `BOOTSTRAP_PILOT_EMAIL` / `PILOT_EMAIL` (password from env only) |
| Super Admin (platform seed) | `BOOTSTRAP_ADMIN_EMAIL` (default `admin@sambhalhub.in`) |

Passwords are **not published** here. On localhost, `POST /api/demo/ensure-pilot` returns the pilot password in the JSON body; otherwise read the local seed / pilot-tenant constants. Staging and production-like hosts require `ALLOW_DEMO_SEED=1` plus `DEMO_PILOT_SETUP_SECRET`, and never return passwords in API responses.

## URLs

| Surface | Path |
|---|---|
| Login | `/login` |
| Dealer portal | `/portal` |
| Brands / projects | `/portal/brands` |
| Properties | `/portal/properties` |
| CSV import | `/portal/properties` (import actions) / API `/api/inventory/csv` |
| Leads CRM | `/portal/leads` |
| Visits | `/portal/visits` |
| WhatsApp inbox | `/portal/inbox` |
| WhatsApp / bot | `/portal/whatsapp` |
| Billing / subscription request | `/portal/billing` |
| Super Admin subscriptions | `/admin/subscriptions` |
| Super Admin entitlements | `/admin/entitlements` |
| **Public microsite** | `/site/demo-realty` |

## Sample dealer information

- **Dealer:** Demo Realty  
- **Brand:** Demo Realty Properties  
- **Projects:** Green Valley Residency, Urban Heights, Premium Villas  
- **Inventory:** 25 fictional listings (titles include `[FICTIONAL DEMO DATA]`)  
- **Leads:** 8 sample enquiries with `@example.invalid` emails / `91…` fictional mobiles  

## Demonstration sequence

1. **Register (optional live path):** `/register` with a throwaway email — or skip and use the pilot login.  
2. **Login** as the pilot email from env. Confirm amber **Demo tenant** banner.  
3. **Onboarding:** Pilot is pre-completed (`onboarding_completed`). For a fresh register, finish the wizard through microsite publish.  
4. **Brand:** `/portal/brands` — show Demo Realty Properties.  
5. **Projects:** same page — three sample projects.  
6. **Properties:** `/portal/properties` — filter/search sample units.  
7. **CSV:** open import template (`/api/inventory/csv?action=template` or UI); growth plan / override may be required.  
8. **Microsite:** open `/site/demo-realty` in a **logged-out** window/incognito.  
9. **Enquiry:** submit contact form (consent required).  
10. **CRM:** `/portal/leads` — new lead appears.  
11. **Assign:** open lead → assign to self.  
12. **Status:** set to Contacted / Follow-up.  
13. **Site visit:** `/portal/visits` — schedule with customer name/phone.  
14. **Follow-up:** set `follow_up_at` on the lead.  
15. **WhatsApp bot:** `/portal/whatsapp` — show demo/simulated mode (not Connected live).  
16. **Takeover / release:** `/portal/inbox` — takeover the seeded “Demo Inbox Visitor”, then release to bot.  
17. **Subscription request:** `/portal/billing` — request Business (does **not** auto-activate).  
18. **Approve:** login Super Admin → `/admin/subscriptions` → approve.  
19. **Feature:** `/admin/entitlements` — enable e.g. `csv_import` for Demo Realty.  
20. **Verify:** back as dealer — CSV/feature works under entitlement.

Automated equivalent:

```bash
BASE_URL=http://127.0.0.1:3851 npm run verify:dealer-demo
```

## Expected results

| Step | Expect |
|---|---|
| Microsite | 200, demo banner, listings visible |
| Enquiry | Lead in CRM with website source |
| Visit | Status scheduled; WhatsApp visit hooks stay demo |
| Inbox takeover | `HUMAN_TAKEOVER` then release to `BOT_ACTIVE` |
| Subscription request | Pending until admin approve |
| Feature override | Dealer API stops returning 402 for that feature |

## Demo-mode limitations

- No real WhatsApp Cloud API sends  
- No live Meta Ads campaigns  
- No Razorpay live charges (manual / demo payment paths only)  
- Portal publish adapters stay **demo_simulated**  
- Subscription request never auto-activates features  
- Pilot data is fictional — do not collect real PII into this tenant  

## Reset instructions

```bash
DATABASE_URL=… npm run demo:pilot:reset
```

This recreates a **new** `account_id` for `demo-realty`. Other dealers (`aura-estates`, `nestfind`, …) are untouched.

## Troubleshooting

| Issue | Fix |
|---|---|
| Microsite 404 | Ensure `microsite_settings.published=true` — re-run `demo:pilot:reset` |
| Login 401 | Confirm email/password; rate limit — wait 60s or restart server |
| CSV 402 | Approve Growth features or admin override `csv_import` |
| Enquiry 404 | Use `slug: demo-realty` (not raw account_id) |
| Reset refused | Account must be `is_demo`; check `ALLOW_DEMO_PILOT_RESET` |
| CSRF 403 | Same-origin browser / set `Origin` to app host |
