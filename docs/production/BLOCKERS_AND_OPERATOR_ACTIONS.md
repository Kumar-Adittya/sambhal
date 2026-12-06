# Blockers and Operator Actions

**Date:** 2026-12-06  
**Platform go-live decision:** **NOT READY** for full production with live communications/ads/portals.

---

## P0 — Blocks any claim of PRODUCTION_READY

| Blocker | Who | Action |
|---------|-----|--------|
| No Meta/WhatsApp secrets on Vercel project | DevOps + Meta admin | Create **staging** env; set encryption key, app secret, verify token, `WHATSAPP_REQUIRE_SIGNATURE=1`, `WHATSAPP_CERTIFICATION_ENVIRONMENT=staging` |
| No real Meta staging traffic evidence | Ops | Connect test WABA; probe; webhook; template send/receive; confirm `/admin/whatsapp` ledger |
| Portal partner APIs not authorized | Business + portals | Obtain Housing/99acres/Magicbricks/Justdial/NoBroker partner access; replace placeholder publish |
| Communications providers not configured | DevOps | MSG91 + SES secrets; enable channels only after sandbox |
| No managed cron for dispatch | DevOps | Schedule communications-dispatch webhook |
| Production vs staging secret separation | DevOps | Dedicated staging DB + env; never reuse production dealer tokens |
| Billing automated suite unstable | Engineering | Fix `test:billing` cancelled/hook failure before release gate |

---

## P1 — Blocks scale / specific modules

| Blocker | Who | Action |
|---------|-----|--------|
| Attachments stored as DB base64 | Engineering | Introduce object storage |
| Meta Ads spend risk | Operator | Explicit approval; test ad account payment at Meta |
| Embedded Signup App Review | Meta admin | `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` + permissions |
| Custom microsite domains | Product/DevOps | DNS + SSL plan |
| Universal audit coverage | Engineering | Expand audit events |
| `npm audit` / dependency CI | Engineering | Add to pipeline |

---

## P2 — Product completeness

| Blocker | Notes |
|---------|-------|
| Self-registration disabled | By design — demo request → ops onboarding |
| Google Sheets sync | Schema only — implement or remove from marketing claims |
| Standalone pricing page | Redirects to book-demo |
| Live portal HTTP publish | Adapters return awaiting_approval |

---

## What each role must configure

### DevOps
Hosting, DNS, SSL, Postgres backups, Vercel envs, cron, monitoring, `ALLOW_DEMO_SEED=0`, credential encryption keys.

### Meta / provider administrator
Meta App, WABA, webhooks, template approvals, Marketing API app, ad account linkage; MSG91 DLT; SES domain; portal partner consoles.

### Super admin (Sambhaal)
Tenant creation, entitlements, wallet grants, subscription request approval, WhatsApp health monitoring.

### Dealer tenant
Business profile, users, inventory, consent policy, WABA connection, portal credentials, ad account OAuth, payment method at Meta if advertising.

---

## Remaining before onboarding real dealers

1. Staging WA **Live Certified** evidence (or defer WA).  
2. At least one portal with real test lead into correct tenant (or defer portals).  
3. Razorpay test payments or manual billing SOP.  
4. Stable CI including billing tests.  
5. Signed webhook secrets everywhere.  
6. Explicit written approval for production channel enablement.

**CRM + listings + microsite** may be piloted earlier with `is_demo=false` tenants **if** subscriptions and isolation are verified — still without live WA/SMS/ads/portals until those blockers clear.
