# Ad Manager integration (Meta foundations)

## Honesty first

Phase 8 ships **foundations**, not a production-certified Meta Marketing API product.

- Tokens are accepted **server-side only** and never returned to the client (API responses expose `credentials_hint` only).
- Campaign rows created in-app default to `demo=true` / status `draft`.
- Spend and performance figures are stored in `performance` / `spend_to_date` only when synced from authorized Meta data — APIs explicitly note they are **never fabricated**.
- Live Graph verification runs only when `mode='live'`, encrypted credentials exist, and `META_APP_ID` is present; otherwise connection tests are labeled demo and do not claim Graph success.

## Connection model

Table `meta_ad_connections` (unique per `account_id`):

| Field | Role |
|---|---|
| `mode` | `demo` or `live` |
| `connection_status` | `not_connected` / `pending` / `connected` / `error` / `disconnected` |
| Meta identifiers | business id, ad account id, Facebook page, Instagram account |
| `credentials_encrypted` | Server-side token store (base64 placeholder encryption in current code) |
| `credentials_hint` | Masked hint for UI |
| `token_expires_at`, last test timestamps / errors | Ops visibility |
| Optional `brand_id` | Brand-scoped connection |

API: `POST /api/ads` with `action=connect|test|create_campaign|ingest_lead`; `GET /api/ads` returns connection + campaigns without secrets (`src/lib/ads/meta.ts`, `src/app/api/ads/route.ts`). Feature gate: `ad_manager` (demo accounts may bypass for exploration).

**Not implemented as production-ready:** Meta OAuth install flow, Marketing API campaign publish, automatic insights sync, Instagram/Facebook leadgen webhook subscription management.

## Campaigns

Table `meta_ad_campaigns` links to connection + optional `brand_id` / `listing_id` / `project_id`.

- Local create: name, objective (default `LEAD_GENERATION`), daily budget → status `draft`, `demo=true`
- Tracks `leads_count`, optional `external_campaign_id`, `last_synced_at`
- Status enum includes `demo` for explicit non-live rows

## Lead sync into CRM

`ingestMetaAdLead({ accountId, payload, campaignId? })`:

1. Never trusts a payload `account_id` — caller supplies verified tenant
2. Dedupes on `(account_id, external_lead_id)` via `meta_ad_lead_events`
3. Parses Meta lead form `field_data` (name / phone / email)
4. Inserts CRM lead with `source=meta_ads`, `source_channel=meta_ads`, default brand, status `new`
5. Writes timeline activities (`created`, `source_attribution`)
6. Records consent (`purpose=property_enquiry`, `channel=meta_ads`)
7. Marks event `processed` (or `failed` / `duplicate`)

Demo path: `upsertMetaConnection` + `ingestMetaAdLead` covered by `npm run test:phase8`.

## Demo vs live

| Mode | Connection test | Campaign create | Lead ingest |
|---|---|---|---|
| `demo` | Local check for token/page presence; Graph not called | Local draft rows, `demo=true` | Works with sample payloads into CRM |
| `live` | Graph `/me` when token + `META_APP_ID` set | Still local draft until Marketing API publish is built | Same CRM ingest once webhooks/payloads are wired |

Remaining production blockers for Meta Ads are listed in [`PHASE_REPORT.md`](./PHASE_REPORT.md) (Phase 8).

UI for Ad Manager screens is owned by **Naman Rampal / Claude**.
