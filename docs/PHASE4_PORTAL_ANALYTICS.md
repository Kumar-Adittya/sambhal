# Phase 4 — Portal Analytics & Synchronization Monitoring

**Status:** Complete (tested + documented)  
**Branch:** `cursor/portal-integrations-2308`  
**Depends on:** Phases 1–3

## Scope delivered

| Requirement | Delivery |
|---|---|
| Portal analytics dashboard | `/portal/portal-analytics` KPIs + performance cards + charts |
| Portal comparison | Ranked cards for all five portals from live CRM/distribution data |
| Charts | Leads by portal, monthly trends, property/agent, visits, funnel, publish trends |
| Sync monitor | `/portal/sync-monitor` health, jobs, webhooks, retry, raw error details |
| Super admin | Cross-tenant portal KPIs + adoption on `/admin` |
| Reports / export | `portal_performance`, `portal_lead_source`, `portal_publication_history`, `portal_integration_errors` (CSV + Excel) |
| Accuracy | No fabricated metrics; DEMO vs LIVE separated; published = confirmed only; CPL only with spend |

## Data rules

- **Published / active portal listings** count only `portal_listings.status = 'published'`.
- **Demo simulated** rows are shown separately and never inflate published totals.
- **Conversion** = converted portal leads ÷ portal enquiries (actual CRM rows).
- **Cost per lead** shown only when `marketing_campaigns.spend_inr` exists for that portal source; otherwise `—`.
- All dealer queries remain `account_id` scoped. Super admin aggregates are admin-only.

## Key files

- Analytics: `src/lib/integrations/portals/portal-analytics.ts`
- Sync monitor: `src/lib/integrations/portals/sync-monitor.ts`
- Admin aggregates: `src/lib/integrations/portals/admin-analytics.ts`
- UI: `src/app/(portal)/portal/portal-analytics/`, `src/app/(portal)/portal/sync-monitor/`
- Charts: `src/components/portal/portal-analytics-charts.tsx`
- API: `src/app/api/portal/sync-monitor/route.ts`
- Reports: extended `src/lib/reports.ts`
- Tests: `src/lib/integrations/portals/__tests__/analytics.integration.test.ts`

## How to verify

```bash
npm run test:portals
npm run lint
npm run build
```

## Out of Phase 4

- Phase 5 and later portal partnership workflows
- Invented advertising spend / estimated CPL
