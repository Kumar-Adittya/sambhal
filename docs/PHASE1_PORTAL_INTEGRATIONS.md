# Phase 1 — Multi-Portal Integration Foundation

**Status:** Complete (tested + documented)  
**Branch:** `cursor/portal-integrations-2308`  
**Repo:** `Kumar-Adittya/sambhal`

## Scope delivered

| Requirement | Delivery |
|---|---|
| Portal integration dashboard | `/portal/integrations` |
| Five portals | 99acres, Housing.com, Magicbricks, Justdial, NoBroker |
| Connection status + configuration UI | Status badges, Demo Mode / Pending Approval / Disconnect, encrypted credential fields, setup instructions |
| Common adapter interface + registry | `src/lib/integrations/portals/{interface,registry,base-adapter,types}.ts` |
| Mock adapters | Per-portal `adapter.ts` + `mapper.ts` under each portal folder |
| Additive DB (Prisma + PGlite) | `migrations/008_portal_integrations.sql` and `prisma/migrations/20261130120000_portal_integrations/` |
| `account_id` tenant isolation | All portal tables + APIs scoped by session/account |
| No fake external publishing | Demo → `demo_simulated`; live → `publishing_pending` / `pending_approval`; never invents `published` |
| Integration tests | `src/lib/integrations/portals/__tests__/*.integration.test.ts` |

## Architecture notes

- Runtime data access remains **raw SQL** via `src/lib/db.ts` (PGlite when `DATABASE_URL` unset).
- Prisma schema/models updated for Postgres migrate path only; do **not** apply Prisma + legacy SQL to the same empty DB.
- Credentials encrypted at rest (`PORTAL_CREDENTIALS_KEY` / fallback demo key). Ciphertext is never useful in the browser.
- Seed creates demo portal rows per dealer via `ensurePortalIntegrations()` after core dealer seed.

## How to verify

```bash
npm install
npm run test:portals    # Phase 1 integration tests (PGlite)
npm run verify:portals  # dealer + isolation smoke check
npm run lint
npm run build
npm run dev             # http://127.0.0.1:3847 — login meera@auraestates.in (local seed password; not published)
```

Open **Portal Integrations** in the dealer sidebar.

## Acceptance gates (must stay green)

1. All three demo dealers continue working (`aura-estates`, `nestfind`, `sharma-properties`).
2. Aura Estates portal rows/listings never appear under NestFind `account_id`.
3. Existing `/site/[slug]` microsites, QR links, and enquiry forms remain unchanged in URL/slug.

## Explicitly out of Phase 1

Later phases (do not block Phase 1 sign-off):

- Full distribution workflow UX polish beyond foundation adapters
- Production partner API wiring
- Broader CRM analytics expansion

## Test matrix (Phase 1)

| Case | Expected |
|---|---|
| Registry size | 5 portals |
| Demo connect | `demo_mode` |
| Live connect without creds | `awaiting_credentials` |
| Live connect with creds | `pending_approval`, `canPublish=false` |
| Demo publish | `demo_simulated` ≠ `published` |
| Live publish | `publishing_pending` ≠ `published` |
| Credential storage | `v1:` ciphertext, secret not plaintext |
| Tenant isolation | Aura portal account id absent from NestFind queries |
