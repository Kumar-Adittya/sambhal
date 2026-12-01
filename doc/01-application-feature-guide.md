# Sambhal visual feature guide (page by page)

_Updated 1 December 2026. Written for non-technical dealers and partners._

Each section matches a real screen. Open the screenshot, then read what it does and how to use it.

## Status legend

- **Available now** — ready to use
- **Needs plan / setup** — built; needs subscription and/or Meta/portal credentials
- **Coming later / pending** — called out under each page where relevant

## Left menu map

1. **Overview** — Dashboard, WhatsApp, Leads, Follow-ups, Visits, Callbacks
2. **Inventory** — Properties, Brands, Integrations, Distribution, Quotations, Comparisons, Brochures
3. **Growth** — Microsite, Campaigns, Ads, QR, Automations
4. **Insights** — Reports, Portal analytics, Sync monitor
5. **Workspace** — Billing, Onboarding, Settings
6. **Super Admin** — platform staff only

## Marketing home page

**Menu path:** Website → Home (/)  
**Who uses it:** Anyone visiting Sambhal on the internet  
**Status:** Available now

![Marketing home page](screenshots/00-home.png)

### What this page is for

This is the public front door of Sambhal. It introduces the product for property dealers and points visitors to pricing, registration, or sign-in.

### How to use it

1. Read what Sambhal does for dealers in simple language.
1. Use the top links or buttons to open Pricing, Register, or Login.
1. No login is required on this page.

### Helpful tips

- Share this page with a new dealer who has never used Sambhal.

## Pricing plans

**Menu path:** Website → Pricing (/pricing)  
**Who uses it:** Dealers comparing packages before buying  
**Status:** Available now

![Pricing plans](screenshots/00-pricing.png)

### What this page is for

Shows plan options. Each plan unlocks different modules such as WhatsApp, Ads, or portal distribution.

### How to use it

1. Compare which modules you need (leads, WhatsApp, ads, portals).
1. Choose a plan and continue to registration, or upgrade later from Billing.
1. Meta advertising spend is billed by Meta to your ad account — not collected by Sambhal as ad budget.

### Helpful tips

- If you already have an account, upgrade from Portal → Billing.

## Create a dealer account

**Menu path:** Website → Register (/register)  
**Who uses it:** New property dealers joining Sambhal  
**Status:** Available now

![Create a dealer account](screenshots/00-register.png)

### What this page is for

A short form to create your agency account so you can log in to the dealer portal.

### How to use it

1. Enter your business name, email, and password.
1. Submit the form to create the account.
1. Sign in and complete Onboarding inside the portal.

### Helpful tips

- Use a business email you check daily.

## Sign in

**Menu path:** Website → Login (/login)  
**Who uses it:** Existing dealers and Super Admins  
**Status:** Available now

![Sign in](screenshots/00-login.png)

### What this page is for

Secure sign-in page. Dealers land in the portal; Super Admins land in the admin console.

### How to use it

1. Enter email and password.
1. Click Sign in.
1. If details are wrong, correct them and try again.

### Helpful tips

- Demo dealer: meera@auraestates.in / demo1234. Demo admin: admin@sambhalhub.in / admin1234.

## Your public property website

**Menu path:** Public microsite (/site/your-brand)  
**Who uses it:** Buyers and enquirers (no login)  
**Status:** Available now

![Your public property website](screenshots/00-microsite-public.png)

### What this page is for

Each dealer gets a public mini-website showing listings and an enquiry form. Enquiries become leads in your CRM automatically.

### How to use it

1. Visitors browse featured properties.
1. They submit name, phone, and message.
1. You see the enquiry under Portal → Leads with source microsite.

### Helpful tips

- Customise under Portal → Microsite. Custom own-domain setup is still planned.

> **Still planned / setup needed:** Automatic custom domain (your own .com) is planned — today you share the /site/… link.

## Dealer dashboard

**Menu path:** Left menu → Overview → Dashboard  
**Who uses it:** Dealer admin after login  
**Status:** Available now

![Dealer dashboard](screenshots/01-dashboard.png)

### What this page is for

Your daily home screen. It summarises open work — leads, follow-ups, visits — and shortcuts into main modules.

### How to use it

1. Glance at counts and recent activity.
1. Click any card or left-menu item to jump into that module.
1. Use the left sidebar groups: Overview, Inventory, Growth, Insights, Workspace.

### Helpful tips

- Start every morning here, then open Smart follow-ups.

## WhatsApp inbox

**Menu path:** Left menu → Overview → WhatsApp inbox  
**Who uses it:** Sales desk staff handling chats  
**Status:** Needs plan / setup

![WhatsApp inbox](screenshots/02-inbox.png)

### What this page is for

All WhatsApp conversations with buyers in one place. The bot can answer first; a human can take over any time.

### How to use it

1. Open a conversation from the list.
1. Read buyer messages and bot replies.
1. Take over when a human should reply; release back to the bot when done.

### Helpful tips

- Needs WhatsApp on your plan and a connected WhatsApp Business number.

> **Still planned / setup needed:** Live WhatsApp Cloud API + Meta approval required for production messaging beyond test numbers.

## Connect WhatsApp Business

**Menu path:** Left menu → Overview → WhatsApp setup  
**Who uses it:** Dealer admin configuring messaging  
**Status:** Needs plan / setup

![Connect WhatsApp Business](screenshots/03-whatsapp-setup.png)

### What this page is for

Connect your official WhatsApp Business credentials. Tokens are stored encrypted.

### How to use it

1. Confirm your plan includes WhatsApp.
1. Enter Phone Number ID / WABA details from Meta.
1. Test connection until status shows Connected.
1. Demo mode stays simulated — it will not send real WhatsApp messages.

### Helpful tips

- If locked, request a plan upgrade from Billing.

## Leads (enquiry CRM)

**Menu path:** Left menu → Overview → Leads  
**Who uses it:** Everyone on the sales desk  
**Status:** Available now

![Leads (enquiry CRM)](screenshots/04-leads.png)

### What this page is for

Master list of all enquiries — microsite, WhatsApp, ads, portals, and manual entry.

### How to use it

1. Scan the list; search for a buyer.
1. Open a lead to see history, notes, visits, and messages.
1. Update status as you progress.
1. Add follow-ups, visits, or quotations from the lead.

### Helpful tips

- No AI hot/warm lead scoring in V1 — use operational status and follow-ups.

## Smart follow-ups

**Menu path:** Left menu → Overview → Smart follow-ups  
**Who uses it:** Agents prioritising daily calls  
**Status:** Available now

![Smart follow-ups](screenshots/05-follow-ups.png)

### What this page is for

A priority list of who needs attention today — based on CRM activity.

### How to use it

1. Open the list at the start of the day.
1. Call or message the top items first.
1. Mark outcomes so the list stays fresh.

### Helpful tips

- Pair with WhatsApp inbox for faster replies.

## Site visits

**Menu path:** Left menu → Overview → Site visits  
**Who uses it:** Agents scheduling property showings  
**Status:** Available now

![Site visits](screenshots/06-visits.png)

### What this page is for

Plan and track physical site visits with buyers — date, property, outcome.

### How to use it

1. Create a visit linked to a lead and property.
1. Record whether the buyer came and what they said.
1. Use outcomes to decide next steps.

### Helpful tips

- Always link visits to the correct lead.

## Callbacks

**Menu path:** Left menu → Overview → Callbacks  
**Who uses it:** Desk handling “please call me” requests  
**Status:** Available now

![Callbacks](screenshots/07-callbacks.png)

### What this page is for

Queue of people who asked for a callback so return calls are not missed.

### How to use it

1. Open pending callbacks.
1. Call the buyer and mark completed or reschedule.
1. Add a short note for the next agent.

### Helpful tips

- Clear callbacks every evening.

## Property inventory

**Menu path:** Left menu → Inventory → Properties  
**Who uses it:** Dealer staff managing listings  
**Status:** Available now

![Property inventory](screenshots/08-properties.png)

### What this page is for

Your source of truth for sale/rent stock. The WhatsApp bot and microsite read prices from here.

### How to use it

1. Add a property with accurate price and status.
1. Edit when price or availability changes.
1. Import many rows via CSV if your plan includes CSV import.

### Helpful tips

- Keep sold/rented units marked unavailable.

## Brands & projects

**Menu path:** Left menu → Inventory → Brands & projects  
**Who uses it:** Dealers handling multiple builder brands  
**Status:** Needs plan / setup

![Brands & projects](screenshots/09-brands.png)

### What this page is for

Organises work as Brand → Project → Properties so multi-brand agencies do not mix inventory.

### How to use it

1. Create a brand.
1. Add projects under that brand.
1. Attach properties to the right project.

### Helpful tips

- Requires multi-brand on your plan.

## Portal integrations

**Menu path:** Left menu → Inventory → Integrations  
**Who uses it:** Dealers distributing listings to 99acres, Housing, Magicbricks, etc.  
**Status:** Needs plan / setup

![Portal integrations](screenshots/10-integrations.png)

### What this page is for

Connect listing portals and manage how leads come back. Demo mode simulates; live publish needs official portal access.

### How to use it

1. Open Integrations when your plan includes portal modules.
1. Follow each portal’s connection steps.
1. Treat Demo as practice — it does not mean your listing is live yet.

### Helpful tips

- Use Portal onboarding for a guided checklist of blockers.

> **Still planned / setup needed:** Most live portal APIs still need partner credentials and certification.

## Portal onboarding wizard

**Menu path:** Left menu → Inventory → Portal onboarding  
**Who uses it:** Dealer admin preparing portal go-live  
**Status:** Needs plan / setup

![Portal onboarding wizard](screenshots/11-portal-onboarding.png)

### What this page is for

Step-by-step checklist explaining what is ready vs blocked for each listing portal.

### How to use it

1. Walk through each portal card.
1. Note missing API access.
1. Share blockers with your Sambhal operator.

### Helpful tips

- Do not promise “live on all portals” until this wizard shows ready.

## Listing distribution

**Menu path:** Left menu → Inventory → Distribution  
**Who uses it:** Staff publishing selected properties outward  
**Status:** Needs plan / setup

![Listing distribution](screenshots/12-distribution.png)

### What this page is for

Choose which listings go to which connected portals and monitor publish status.

### How to use it

1. Select properties to distribute.
1. Pick target portals.
1. Review job status / errors.

### Helpful tips

- Demo distribution jobs are simulated.

## Quotations

**Menu path:** Left menu → Inventory → Quotations  
**Who uses it:** Sales team sending price offers  
**Status:** Available now

![Quotations](screenshots/13-quotations.png)

### What this page is for

Create professional price quotations for buyers tied to properties and leads.

### How to use it

1. Start a new quotation from a lead or property.
1. Review amounts and terms.
1. Share with the buyer.

### Helpful tips

- Update inventory prices before generating quotes.

## Property comparisons

**Menu path:** Left menu → Inventory → Comparisons  
**Who uses it:** Agents helping buyers choose between options  
**Status:** Available now

![Property comparisons](screenshots/14-compare.png)

### What this page is for

Build side-by-side comparison links so buyers can see differences clearly.

### How to use it

1. Pick two or more properties.
1. Generate a comparison share link.
1. Send the link on WhatsApp or email.

### Helpful tips

- Useful after a site visit when the buyer is undecided.

## Brochures

**Menu path:** Left menu → Inventory → Brochures  
**Who uses it:** Marketing / sales preparing shareable property packs  
**Status:** Available now

![Brochures](screenshots/15-brochures.png)

### What this page is for

Generate brochure-style collateral from your listings for sharing with buyers.

### How to use it

1. Select properties or a project.
1. Generate the brochure.
1. Download or share the link.

### Helpful tips

- Keep photos and descriptions updated in inventory first.

## Microsite settings

**Menu path:** Left menu → Growth → Microsite  
**Who uses it:** Dealer admin managing the public website  
**Status:** Available now

![Microsite settings](screenshots/16-microsite.png)

### What this page is for

Control branding, contact info, featured listings, and the public /site/… page buyers see.

### How to use it

1. Update phone, WhatsApp, and address.
1. Choose featured properties.
1. Preview and share the public link.

### Helpful tips

- Put the microsite link on visiting cards and QR posters.

> **Still planned / setup needed:** Own custom domain automation is planned.

## WhatsApp campaigns

**Menu path:** Left menu → Growth → Campaigns  
**Who uses it:** Marketing running bulk template messages  
**Status:** Needs plan / setup

![WhatsApp campaigns](screenshots/17-campaigns.png)

### What this page is for

Send approved WhatsApp template campaigns to selected lead lists (when entitled).

### How to use it

1. Pick audience and template.
1. Review before send.
1. In demo, sends are simulated.

### Helpful tips

- Respect opt-outs. Requires WhatsApp campaigns on plan.

## Ads manager (Facebook & Instagram)

**Menu path:** Left menu → Growth → Ads manager  
**Who uses it:** Dealer running Meta ads for housing leads  
**Status:** Needs plan / setup

![Ads manager (Facebook & Instagram)](screenshots/18-ads.png)

### What this page is for

Connect Meta, create housing-compliant campaigns, review before publish, and pull performance. Demo campaigns never spend money.

### How to use it

1. Connect Meta when entitled.
1. Create campaign / ad set / creative with Housing special category rules.
1. Review carefully; confirm publish only when ready.
1. Meta bills your Ad Account directly.
1. Lead form leads flow into CRM with campaign attribution.

### Helpful tips

- Production needs Meta App Review and a real Ad Account.

> **Still planned / setup needed:** Full live paid E2E, richer Meta preview, and some carousel paths are still pending.

## QR codes

**Menu path:** Left menu → Growth → QR codes  
**Who uses it:** Field / offline marketing  
**Status:** Available now

![QR codes](screenshots/19-qr.png)

### What this page is for

Create QR posters that open your microsite or listing pages so offline walk-ins become digital leads.

### How to use it

1. Generate a QR for microsite or a property.
1. Print and place at site / office.
1. Scan to verify the landing page.

### Helpful tips

- Pair QR with a clear call-to-action.

## Automations

**Menu path:** Left menu → Growth → Automations  
**Who uses it:** Dealer admin reducing manual follow-up work  
**Status:** Needs plan / setup

![Automations](screenshots/20-automations.png)

### What this page is for

Rule-based reminders and jobs that run in the background.

### How to use it

1. Enable rules that match your process.
1. Monitor that jobs complete.
1. Adjust if agents get too many or too few nudges.

### Helpful tips

- Requires automations on your plan.

## Reports

**Menu path:** Left menu → Insights → Reports  
**Who uses it:** Owners reviewing business performance  
**Status:** Available now

![Reports](screenshots/21-reports.png)

### What this page is for

Operational reports on leads and pipeline activity for your agency only.

### How to use it

1. Open Reports weekly/monthly.
1. Use numbers to coach the team.
1. Export or screenshot for partners if needed.

### Helpful tips

- Other dealers’ data is never mixed with yours.

## Portal analytics

**Menu path:** Left menu → Insights → Portal analytics  
**Who uses it:** Dealers measuring listing-portal performance  
**Status:** Needs plan / setup

![Portal analytics](screenshots/22-portal-analytics.png)

### What this page is for

Analytics for portal distribution when portal integrations are enabled.

### How to use it

1. Review publish / lead metrics per portal.
1. Spot portals that bring quality enquiries.

### Helpful tips

- Meaningful only after live portal connections exist.

## Sync monitor

**Menu path:** Left menu → Insights → Sync monitor  
**Who uses it:** Ops checking whether portal jobs succeeded  
**Status:** Needs plan / setup

![Sync monitor](screenshots/23-sync-monitor.png)

### What this page is for

Health view for sync/publish jobs — successes, failures, retries.

### How to use it

1. Look for failed jobs.
1. Retry or fix credentials when sync fails.
1. Escalate partner API issues via onboarding.

### Helpful tips

- Check this after any bulk distribution.

## Billing & subscription

**Menu path:** Left menu → Workspace → Billing  
**Who uses it:** Dealer admin managing the plan  
**Status:** Available now

![Billing & subscription](screenshots/24-billing.png)

### What this page is for

See your current plan and request an upgrade. Cash/UPI/bank payments are verified by Super Admin before modules unlock.

### How to use it

1. Review current plan and feature locks.
1. Submit an upgrade request.
1. Pay as instructed.
1. Wait for Super Admin verification — then WhatsApp/Ads/Portals unlock.

### Helpful tips

- Requests never auto-activate features.

## Dealer onboarding checklist

**Menu path:** Left menu → Workspace → Onboarding  
**Who uses it:** New dealers in the first week  
**Status:** Available now

![Dealer onboarding checklist](screenshots/25-onboarding.png)

### What this page is for

Guided checklist to finish setup — profile, inventory, microsite, and optional integrations.

### How to use it

1. Complete each step in order.
1. Mark items done as you finish.
1. Return here until your workspace is ready.

### Helpful tips

- Do not skip accurate inventory.

## Workspace settings

**Menu path:** Left menu → Workspace → Settings  
**Who uses it:** Dealer admin  
**Status:** Available now

![Workspace settings](screenshots/26-settings.png)

### What this page is for

Account preferences and workspace configuration for your agency.

### How to use it

1. Update business profile details.
1. Review workspace preferences on this screen.
1. Sign out from the account menu on a shared computer.

### Helpful tips

- Keep phone numbers consistent with the microsite.

## Super Admin home

**Menu path:** Super Admin → Home (/admin)  
**Who uses it:** Sambhal platform operators only  
**Status:** Available now

![Super Admin home](screenshots/30-admin.png)

### What this page is for

Platform control centre to oversee dealer accounts (not a normal dealer screen).

### How to use it

1. Sign in with Super Admin credentials.
1. Review dealers overview.
1. Jump to Billing, Subscription requests, or Entitlements.

### Helpful tips

- Dealers do not need this for daily sales work.

## Billing console

**Menu path:** Super Admin → Billing console  
**Who uses it:** Platform finance / ops  
**Status:** Available now

![Billing console](screenshots/31-admin-billing.png)

### What this page is for

Record and review payments related to dealer subscriptions.

### How to use it

1. Find the dealer payment.
1. Record UPI/Bank/Cash verification details.
1. Keep notes for audit.

### Helpful tips

- Always verify money received before approving upgrades.

## Subscription requests

**Menu path:** Super Admin → Sub requests  
**Who uses it:** Platform ops approving dealer upgrades  
**Status:** Available now

![Subscription requests](screenshots/32-admin-subscriptions.png)

### What this page is for

Queue of dealer plan requests. Approve only after payment verification.

### How to use it

1. Open pending requests.
1. Confirm payment in Billing console.
1. Approve or reject with a clear reason.

### Helpful tips

- Approval unlocks entitled modules for that dealer only.

## Feature entitlements

**Menu path:** Super Admin → Entitlements  
**Who uses it:** Platform ops controlling which modules a dealer can use  
**Status:** Available now

![Feature entitlements](screenshots/33-admin-entitlements.png)

### What this page is for

Matrix of feature switches (WhatsApp, Ads, Portals, limits) per dealer account.

### How to use it

1. Select the dealer.
1. Enable only features included in their paid plan.
1. Save and ask the dealer to refresh.

### Helpful tips

- Document why a temporary pilot feature was enabled.

## Planned and pending (all documents)

- Meta App Review + live paid Ads E2E
- WhatsApp Cloud API beyond test numbers
- Official listing-portal APIs after partner certification
- Custom microsite domains
- Richer Meta ad preview / full carousel publish
- EdTech / Fitness / Events verticals — not in this product
- AI hot/warm lead scoring — intentionally not in V1
