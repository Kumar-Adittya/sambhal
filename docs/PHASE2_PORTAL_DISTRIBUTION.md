# Phase 2 — Multi-Portal Property Distribution Engine

**Status:** Complete (tested + documented)  
**Branch:** `cursor/portal-integrations-2308`  
**Depends on:** Phase 1 foundation (`docs/PHASE1_PORTAL_INTEGRATIONS.md`)

## Scope delivered

| Requirement | Delivery |
|---|---|
| Distribution dashboard | `/portal/distribution` |
| Property selection | Inventory-backed select + search |
| Multi-portal selection | Chips with connection status + strategy |
| Portal-specific preview | Mapped payload JSON + validation issues |
| Publish / update / delist / retry | Via `/api/portal/distribution` |
| Publication history | Search, status/portal filters, pagination |
| Background jobs | DB-backed `portal_publish_jobs` (no Redis) |
| External listing IDs | Stored on `portal_listings` |
| Authorized export | CSV/XML/manual payloads labeled export-only |
| Tenant isolation | All queries scoped by session `account_id` |

## Publication statuses

`draft` · `validation_failed` · `queued` · `processing` · `awaiting_approval` · `published` · `rejected` · `failed` · `expired` · `delisted` · `demo_simulated`

- **Published** only via `confirmPublication` after an authorized partner confirmation.
- **DEMO** mocks end as `demo_simulated` (or `delisted` for demo delist) and never as live Published.

## Portal mappers

Separate mappers for 99acres, Housing.com, Magicbricks, Justdial, NoBroker map title, description, category, sale/rent, price, area, bedrooms, bathrooms, furnishing, location, amenities, images, and dealer contact where supported.

## Key files

- UI: `src/app/(portal)/portal/distribution/`
- API: `src/app/api/portal/distribution/route.ts`
- Jobs: `src/lib/integrations/portals/jobs.ts`
- Service: `submitDistribution`, `confirmPublication`, `listPortalListings`
- Migrations: `migrations/009_portal_distribution_jobs.sql` + Prisma twin
- Tests: `src/lib/integrations/portals/__tests__/distribution.integration.test.ts`

## How to verify

```bash
npm run test:portals
npm run lint
npm run build
```

Sign in as `meera@auraestates.in` (local seed password) → **Distribution**.

## Acceptance gates

1. Three demo dealers still work; inventory unchanged for non-distribution flows.
2. NestFind cannot preview/publish an Aura Estates listing.
3. Demo/export flows never display status as live **Published**.
4. Failed jobs can be retried; duplicate live publish is blocked once Published.

## Out of Phase 2

- Live partner webhook that auto-confirms Published (later)
- Lead ingest CRM expansion (Phase 3 — already separate; not required to re-run here)
