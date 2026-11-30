# Phase 3 — Centralized Lead Synchronization

**Status:** Complete (tested + documented)  
**Branch:** `cursor/portal-integrations-2308`  
**Depends on:** Phase 1 foundation + Phase 2 distribution

## Scope delivered

| Requirement | Delivery |
|---|---|
| Webhook receivers | `POST /api/webhooks/portals/[portal]` for all five portals |
| Auth + signatures | Shared secret, HMAC (`x-sambhal-signature` / `x-hub-signature-256`), or demo unsigned |
| Tenant resolution | Verified UUID/slug headers or unique external listing — **never** payload `account_id` |
| Raw payload storage | `portal_webhook_events` + async `portal_webhook_jobs` queue |
| Idempotency | Event id + external lead id; phone/email duplicates keep history |
| Lead normalization | Common CRM shape mapped to Sambhal `leads` columns |
| Assignment | Round robin / manual / location / property-owner rules |
| CRM extensions | Source filter, external id, linked property, assignee, timeline, follow-ups |
| Notifications | New / assignment / repeat / follow-up via automation logs + prefs |
| Analytics | Leads by portal / property / agent, conversion, new vs contacted, duplicates |
| Fallbacks | Authorized email/API ingest; Justdial webhook → 405 with ingest hint |
| DEMO samples | Idempotent seed for all five portals labelled `[DEMO]` |

## Common lead format → Sambhal CRM

```json
{
  "account_id": "<resolved tenant>",
  "source": "99acres",
  "external_lead_id": "LEAD-1001",
  "customer_name": "Rahul Kumar",
  "phone": "+919876543210",
  "email": "rahul@example.com",
  "property_external_id": "EXT-100",
  "message": "Interested in this property",
  "status": "new"
}
```

Mapped columns: `name`, `mobile`, `email`, `external_lead_id`, `listing_id` / `portal_listing_id`, `source`, `message`, `assigned_to_user_id`, `follow_up_at`, `duplicate_of`.

## Endpoints

```
POST /api/webhooks/portals/99acres
POST /api/webhooks/portals/housing
POST /api/webhooks/portals/magicbricks
POST /api/webhooks/portals/justdial   # 405 when webhook unsupported → use ingest
POST /api/webhooks/portals/nobroker
POST /api/portal/leads/ingest         # email | api | poll fallback
PATCH /api/leads/:id                  # status, assignee, follow-up, notes
```

Headers:

- `x-sambhal-portal-secret` — shared secret
- `x-sambhal-signature` / `x-hub-signature-256` — HMAC-SHA256 of raw body
- `x-sambhal-account-id` / `x-sambhal-account-slug` — verified tenant hints only

## Duplicate policy

| Signal | Behaviour |
|---|---|
| Same portal + external lead id | Idempotent; activity + repeat notification; no silent discard |
| Same phone / email (same tenant) | New enquiry row with `duplicate_of` + timeline |
| Cross-tenant | Never merges; NestFind cannot see Aura leads |

## Assignment strategies

Stored in `lead_assignment_rules` (per account):

- `property_owner` (default)
- `location`
- `round_robin`
- `manual`

Uses existing `portal_users` with `dealer_admin` role; never crosses tenants.

## Key files

- Ingest: `src/lib/integrations/portals/lead-ingest.ts`
- Assignment: `src/lib/integrations/portals/lead-assignment.ts`
- Analytics: `src/lib/integrations/portals/lead-analytics.ts`
- Async jobs: `src/lib/integrations/portals/webhook-jobs.ts`
- Auth: `src/lib/integrations/portals/webhook-auth.ts`
- Demo samples: `src/lib/integrations/portals/demo-leads.ts`
- Webhook route: `src/app/api/webhooks/portals/[portal]/route.ts`
- CRM UI: `src/app/(portal)/portal/leads/`
- Migration: `migrations/010_portal_lead_sync.sql`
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
  -d '{"enquiryId":"demo-1","name":"Demo Buyer","mobile":"9876543210","message":"Hello","_demo":true}'
```

## Acceptance gates

1. Three demo dealers still work; microsite URLs unchanged.
2. Aura lead ingest never appears under NestFind CRM.
3. Missing/ambiguous account resolution fails closed.
4. Duplicate webhook events do not create duplicate CRM rows; phone/email repeats keep history.
5. Justdial email channel tags `[email]`; DEMO samples tagged `[DEMO]`.
6. Assignment, notifications, analytics, and webhook job retries covered by tests.

## Out of Phase 3

- Phase 4 reporting / attribution dashboards expansion
- Live partner-specific signature schemes beyond shared secret / HMAC
- Full n8n workflow authoring UI
