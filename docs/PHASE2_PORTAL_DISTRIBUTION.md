# Phase 2 — Multi-Portal Property Distribution

**Status:** Complete (tested + documented)  
**Branch:** `cursor/portal-integrations-2308`  
**Depends on:** Phase 1 foundation (`docs/PHASE1_PORTAL_INTEGRATIONS.md`)

## Scope delivered

| Requirement | Delivery |
|---|---|
| Distribution dashboard | `/portal/distribution` |
| Select existing property | Inventory-backed select (session `account_id`) |
| Select multiple portals | Multi-select chips with status + strategy |
| Portal-specific preview | Preview & validate with mapped payload JSON |
| Validate missing fields | Adapter `validateProperty` issues (error/warning) |
| Submit publishing requests | `publish` via `/api/portal/distribution` |
| Track publishing status | Publishing tracker + recent sync activity |
| Update published properties | `update` action |
| Request delisting | `delist` action |
| Retry failed operations | `retry` only for failed/pending rows |
| Strategies | `rest_api`, `xml_feed`, `csv_export`, `manual` |
| Authorized export | `export` downloads mapped payload; labeled **export only — not published** |
| No fake live publication | Demo → `demo_simulated`; live → pending; never invents `published` |
| Tenant isolation | Listing lookups always `account_id` + `listing_id` |

## Key files

- UI: `src/app/(portal)/portal/distribution/`
- API: `src/app/api/portal/distribution/route.ts`
- Service: `previewDistribution`, `submitDistribution`, `buildDistributionExport`, `listPortalSyncLogs`
- Tests: `src/lib/integrations/portals/__tests__/distribution.integration.test.ts`

## How to verify

```bash
npm run test:portals
npm run lint
npm run build
npm run dev
```

Sign in as `meera@auraestates.in` / `demo1234` → **Distribution**.

## Acceptance gates

1. Three demo dealers still work.
2. NestFind cannot preview/publish an Aura Estates listing.
3. Demo/export flows never display status as live **Published**.

## Out of Phase 2

- Live partner API confirmation that flips status to `published`
- Webhook lead ingest CRM expansion (later phase)
