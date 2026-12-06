# Phase 9D — Dealer pilot demo readiness report

**Branch:** `cursor/phase8-real-estate-2308`  
**Scope:** Isolated Demo Realty tenant, demo labels, guide/feedback docs, E2E journey verification.  
**Deployed to production:** No.

## Demo tenant setup

| Field | Value |
|---|---|
| Slug | `demo-realty` |
| Account | Unique UUID per create/reset (`is_demo=true`) |
| Email | From env `BOOTSTRAP_PILOT_EMAIL` / `PILOT_EMAIL` (not hardcoded) |
| Password | Not published — local `ensure-pilot` response / pilot-tenant constant only |
| Brand | Demo Realty Properties |
| Projects | Green Valley Residency, Urban Heights, Premium Villas |
| Listings | 25 (marked `[FICTIONAL DEMO DATA]`) |
| Leads | 8 sample + walkthrough enquiry during verify |
| Microsite | `/site/demo-realty` (published) |

Commands: `npm run demo:pilot` / `npm run demo:pilot:reset`

## Access instructions

1. Ensure Postgres seeded/migrated and app running.  
2. `npm run demo:pilot:reset`  
3. Open `/login` → pilot credentials above.  
4. Incognito: `/site/demo-realty`  
5. Super Admin for approvals: `admin@sambhalhub.in` (local seed password only; blocked on production-like hosts).

Full script: [`DEALER_DEMO_GUIDE.md`](./DEALER_DEMO_GUIDE.md). Feedback form: [`DEALER_PILOT_FEEDBACK.md`](./DEALER_PILOT_FEEDBACK.md).

## End-to-end workflow results

`BASE_URL=http://127.0.0.1:3851 npm run verify:dealer-demo` → **PASS** (16 steps), including:

- Public microsite (logged out)  
- Enquiry → CRM  
- Lead status, assign, follow-up  
- Site visit  
- Inventory / brands / CSV surface  
- WhatsApp inbox takeover + release (simulated)  
- Subscription request → Super Admin approve  
- Feature enable → dealer CSV access  

## Routes verified

`/login`, `/portal`, `/portal/brands`, `/portal/properties`, `/portal/leads`, `/portal/visits`, `/portal/inbox`, `/portal/whatsapp`, `/portal/billing`, `/admin/subscriptions`, `/admin/entitlements`, `/site/demo-realty`, plus APIs used by the verify script.

## Demo integration limitations

- WhatsApp / Meta / portal publish / payments remain simulated  
- No real subscription auto-activation  
- Demo banner in portal + microsite  
- Reset never targets non-`is_demo` accounts  

## Fixes in this phase

- Pilot seed/reset tooling  
- Portal + microsite demo labels  
- Guide + feedback docs  
- `verify:dealer-demo` journey script  

## Test results (this pass)

| Command | Result |
|---|---|
| `npm run verify:dealer-demo` | PASS (16 steps) |
| `npm run test:journeys` | PASS (5) |
| `npm run test:phase8` | PASS (10) |
| `npm run test:phase9` | PASS (13) |
| `npm run test:billing` | PASS (23) |
| `npm run test:whatsapp` | PASS (12) |
| `npm run lint` | PASS (0 errors; 1 pre-existing warning) |
| `npm run build` | PASS |

## Remaining demo blockers

- Shared staging host should rotate demo passwords and disable public registration abuse  
- Facilitator should use incognito for microsite so dealer session cookies do not confuse the story  
- Real dealer PII must never be loaded into `demo-realty`  

**Stopped for approval** — no Phase 10, no production deploy.
