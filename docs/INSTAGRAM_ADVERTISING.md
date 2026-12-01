# Instagram advertising (Phase 9F)

## Three distinct concepts

1. **Organic Instagram connection** — professional account linked via Page (`instagram_business_account`).
2. **Instagram advertising identity** — `instagram_actor_id` on creatives / campaigns for Marketing API.
3. **Instagram placements** — ad set `instagram_positions` / publisher platforms inside a Meta campaign.

Organic connection **does not** automatically grant advertising capability.

## Eligibility (`evaluateInstagramAdvertisingEligibility`)

Requires:

- Discovered or connected Instagram professional account
- Associated Facebook Page
- Live Meta OAuth credentials
- Entitlement `meta_instagram_ads` (defaults with `ad_manager`)

## Creative constraints

Aspect-ratio warnings for feed (prefer 4:5–1.91:1). Image/video MIME validation shared with creative module.

## Publish path

Instagram identity is passed as `instagram_actor_id` on `object_story_spec` when creating ad creatives through the Marketing API — the supported Meta workflow (not a separate unofficial Instagram Ads API).
