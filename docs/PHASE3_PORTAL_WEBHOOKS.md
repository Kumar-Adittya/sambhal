# Phase 3 — Portal Webhooks & Lead Normalization

**Status:** Complete (tested + documented)  
**Branch:** `cursor/portal-integrations-2308`  
**Depends on:** Phase 1 foundation + Phase 2 distribution

## Scope delivered

| Requirement | Delivery |
|---|---|
| Webhook receivers | `POST /api/webhooks/portals/[portal]` for all five portals |
| Auth + rate limit | Shared secret (`x-sambhal-portal-secret`) or demo unsigned; IP rate limit |
| Tenant resolution | UUID header, account slug header, or unique external listing match |
| Lead normalization | Per-portal `normalizeLead` mappers → CRM `leads` |
| Dedup | `portal_webhook_events.event_id` + `leads.external_lead_id` |
| Channels | `webhook` \| `email` \| `api` (Justdial email fallback) |
| Authorized fallback ingest | `POST /api/portal/leads/ingest` (session or secret) |
| CRM wiring | Activities, website_events attribution, notification prefs + automation logs |
| Tenant isolation | Lead always scoped to resolved `account_id`; NestFind cannot see Aura leads |

## Endpoints

### Portal webhooks

```
POST /api/webhooks/portals/99acres
POST /api/webhooks/portals/housing
POST /api/webhooks/portals/magicbricks
POST /api/webhooks/portals/justdial
POST /api/webhooks/portals/nobroker
```

Headers:

- `x-sambhal-portal-secret` — required when `PORTAL_WEBHOOK_SECRET` / `N8N_WEBHOOK_SECRET` is set
- `x-sambhal-account-id` — optional UUID tenant hint
- `x-sambhal-account-slug` — optional slug tenant hint (`aura-estates`, `nestfind`, …)

### Email / API fallback

```
POST /api/portal/leads/ingest
```

Body:

```json
{
  "portal_code": "justdial",
  "channel": "email",
  "payload": { "jd_lead_id": "...", "cname": "...", "mobile": "..." }
}
```

Auth: dealer session **or** shared secret + `account_id` / `account_slug`.

## Account resolution rules

1. Verified `account_id` hint (must exist in `accounts`)
2. Verified `account_slug` hint
3. Unique `portal_listings.external_listing_id` match for that portal (refuse if ambiguous across tenants)
4. Otherwise `account_unresolved` (HTTP 422) — never invent a tenant

## Key files

- Ingest: `src/lib/integrations/portals/lead-ingest.ts`
- Auth: `src/lib/integrations/portals/webhook-auth.ts`
- Webhook route: `src/app/api/webhooks/portals/[portal]/route.ts`
- Fallback route: `src/app/api/portal/leads/ingest/route.ts`
- Tests: `src/lib/integrations/portals/__tests__/webhooks.integration.test.ts`

## How to verify

```bash
npm run test:portals
npm run lint
npm run build
```

Demo webhook (secret unset = demo auth):

```bash
curl -s -X POST http://127.0.0.1:3847/api/webhooks/portals/99acres \
  -H 'content-type: application/json' \
  -H 'x-sambhal-account-slug: aura-estates' \
  -d '{"enquiryId":"demo-1","name":"Demo Buyer","mobile":"9876543210","message":"Hello"}'
```

## Acceptance gates

1. Three demo dealers still work; microsite URLs unchanged.
2. Aura lead ingest never appears under NestFind CRM.
3. Ambiguous or missing account resolution fails closed (`account_unresolved` / `account_ambiguous`).
4. Duplicate webhook events do not create duplicate leads.
5. Justdial email channel tags message with `[email]` and source `justdial`.

## Out of Phase 3

- Live partner signature schemes beyond shared secret
- Full n8n workflow authoring UI
- Phase 4 reporting / attribution dashboards expansion
