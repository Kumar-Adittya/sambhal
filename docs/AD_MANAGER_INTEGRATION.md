# Ad Manager integration (Meta)

## Honesty first

- Tokens are accepted **server-side only** (live path: Meta OAuth) and never returned to the client (API responses expose `credentials_hint` / `has_credentials` only).
- Campaign rows created in-app default to `demo=true` / status `draft`.
- Spend and performance figures are stored only when synced from authorized Meta data — **never fabricated**.
- Live Graph verification runs only when `mode='live'`, encrypted credentials exist, and `META_APP_ID` is present; demo tests do not claim Graph success.

## Phase 9E Release A (OAuth foundation)

See:

- [`META_OAUTH_SETUP.md`](./META_OAUTH_SETUP.md)
- [`META_PERMISSIONS.md`](./META_PERMISSIONS.md)
- [`META_WEBHOOK_SETUP.md`](./META_WEBHOOK_SETUP.md)
- [`PHASE9E_REPORT.md`](./PHASE9E_REPORT.md)

Implemented: OAuth connect/disconnect, encrypted tenant storage, asset discovery/selection, leadgen `subscribed_apps` management, health states, webhook signature verification, audit logs.

## Phase 9F Release B (campaign management)

See:

- [`META_CAMPAIGN_MANAGEMENT.md`](./META_CAMPAIGN_MANAGEMENT.md)
- [`META_CREATIVE_GUIDE.md`](./META_CREATIVE_GUIDE.md)
- [`META_ADS_BUDGET_AND_BILLING.md`](./META_ADS_BUDGET_AND_BILLING.md)
- [`META_INSIGHTS_SYNC.md`](./META_INSIGHTS_SYNC.md)
- [`INSTAGRAM_ADVERTISING.md`](./INSTAGRAM_ADVERTISING.md)
- [`PHASE9F_REPORT.md`](./PHASE9F_REPORT.md)

Implemented: ODAX campaign drafts, ad sets with housing SAC validation, creatives, publish review/idempotency, pause/resume, insights sync queue, Instagram eligibility, property templates. Demo never spends.

## Connection model

Table `meta_ad_connections` (unique per `account_id`) plus `meta_ad_assets`, `meta_oauth_states`, `meta_integration_audit_logs`.

| Field | Role |
|---|---|
| `mode` | `demo` or `live` |
| `connection_status` | `not_connected` / `pending` / `connected` / `permission_required` / `expired` / `error` / `disconnected` |
| Meta identifiers | business id, ad account id, Facebook page, Instagram account |
| `credentials_encrypted` | AES-GCM ciphertext (`PORTAL_CREDENTIALS_KEY`); legacy base64 readable |
| `granted_scopes`, `token_expires_at`, `webhook_status` | Ops / health |
| Optional `brand_id` | Brand-scoped connection |

APIs:

- `GET|POST /api/ads` — health snapshot, demo mapping, disconnect, test, demo campaign, demo ingest
- `POST /api/ads/oauth/start`, `GET /api/ads/oauth/callback`
- `GET|POST /api/ads/assets`
- `GET|POST /api/ads/webhooks`
- Public `GET|POST /api/webhooks/meta/leads`

Feature gate: `ad_manager`.

## Lead sync into CRM

`ingestMetaAdLead` unchanged in attribution rules: tenant from verified caller / page mapping, dedupe on external lead id, `source=meta_ads`.

## Demo vs live

| Mode | Meaning |
|---|---|
| `demo` | Page ID mapping + demo ingest only — **not** Meta OAuth |
| `live` | OAuth + encrypted tokens + discoverable assets + optional confirmed webhook subscriptions |
