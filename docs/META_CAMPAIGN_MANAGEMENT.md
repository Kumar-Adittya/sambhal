# Meta campaign management (Phase 9F Release B)

## API version

Default Graph / Marketing API version: **v21.0** (`META_GRAPH_API_VERSION`).

New campaigns use Outcome-Driven objectives only:

- `OUTCOME_LEADS` (default for real-estate lead forms)
- `OUTCOME_TRAFFIC`
- `OUTCOME_AWARENESS`
- `OUTCOME_ENGAGEMENT`
- `OUTCOME_SALES`

Legacy objectives such as `LEAD_GENERATION` are normalized to ODAX for local drafts and are **not** sent as campaign objectives on create.

## Official endpoints used

| Action | Endpoint |
| --- | --- |
| Create campaign | `POST /act_{ad_account_id}/campaigns` |
| Create ad set | `POST /act_{ad_account_id}/adsets` |
| Create creative | `POST /act_{ad_account_id}/adcreatives` |
| Create ad | `POST /act_{ad_account_id}/ads` |
| Update status | `POST /{campaign_id}` with `status` |
| Read status | `GET /{campaign_id}?fields=id,status,effective_status` |
| Insights | `GET /act_{ad_account_id}/insights` |

## Special Ad Category

Real-estate templates default to `special_ad_categories=["HOUSING"]` with `special_ad_category_country` (default `["IN"]`).

Housing targeting is validated server-side before publish (see targeting module). Rejected configurations return Meta-aligned error codes and guidance — dealer selections are not silently rewritten.

## Local vs Meta status

| Sambhal status | Meaning |
| --- | --- |
| `demo` | Local exploration only |
| `draft` / `ready` | Not on Meta |
| `publishing` | Publish attempt in flight |
| `published` / `active` / `paused` | Meta object exists (IDs stored) |
| `failed` / `rejected` | Publish or delivery problem |
| `archived` | Archived locally and/or on Meta |

A local draft is **never** treated as a published Meta campaign.

## Sambhal APIs

- `GET|POST /api/ads/campaigns` — create/update, ad sets, ads, review, publish, pause/resume/archive, sync
- `GET|POST /api/ads/creatives`
- `GET|POST /api/ads/insights`

Publishing requires `confirm_publish=true` and an `idempotency_key`. Objects are created on Meta as **PAUSED**; resume starts delivery.

## Entitlements

Parent: `ad_manager`. Granular (default on when `ad_manager` is on; Super Admin can disable):

- `meta_ads_publish`
- `meta_instagram_ads`
- `meta_ads_insights`
- `meta_creative_manager`
