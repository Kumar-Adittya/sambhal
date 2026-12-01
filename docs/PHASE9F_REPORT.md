# Phase 9F Release B — Meta Ads campaign management

## Capability matrix

| Capability | Status |
| --- | --- |
| Campaign draft / demo create | Implemented & locally verified |
| Ad set + housing SAC targeting validation | Implemented & locally verified |
| Creative create + local preview | Implemented & locally verified |
| Facebook Page / Ad Account ownership checks | Implemented & locally verified |
| Instagram eligibility vs organic | Implemented & locally verified |
| Publish review + confirm + idempotency | Implemented & locally verified |
| Demo cannot publish / spend | Implemented & locally verified |
| Live Marketing API publish (campaign→adset→creative→ad) | Implemented (requires Meta app + dealer auth) |
| Pause / resume / archive | Implemented (local + Meta when id present) |
| Insights sync queue + snapshots | Implemented (requires live token) |
| Lead attribution extensions | Implemented & locally verified |
| Property campaign templates | Implemented (suggestions only) |
| Granular entitlements | Implemented |
| Meta test-asset E2E publish | Not run in this session (no paid spend) |
| Meta App Review / Advanced Access | External dependency |
| Full Meta Ad Preview API | Not implemented (local preview only) |
| Carousel multi-card publish | Not fully implemented |
| Async Insights report jobs (Meta async) | Not required for initial sync; sync Insights edge used |
| Production deploy | Not done (per instructions) |

## Files / migrations

- `migrations/017_phase9f_meta_campaigns.sql`
- `src/lib/ads/{objectives,targeting,budget,templates,creatives,campaigns,publish,insights,instagram}.ts`
- APIs: `/api/ads/campaigns`, `/api/ads/creatives`, `/api/ads/insights`
- UI: `ads-campaign-panel.tsx` + ads page
- Docs: `META_CAMPAIGN_MANAGEMENT.md`, `META_CREATIVE_GUIDE.md`, `META_ADS_BUDGET_AND_BILLING.md`, `META_INSIGHTS_SYNC.md`, `INSTAGRAM_ADVERTISING.md`, `META_RELEASE_B_TESTING.md`, this report

## Permissions required

Existing Phase 9E scopes plus Marketing API usage of `ads_management` / `ads_read` for publish and insights. Lead Ads permissions unchanged. App Review / Advanced Access required for production dealers outside app roles.

## Known limitations / blockers

- Live publish/insights need configured Meta app, valid tokens, Ad Account permissions, and often App Review.
- Housing advertisers outside restricted regions may still declare HOUSING; dealers remain responsible for policy compliance.
- Local creative preview is not Meta-generated.
- No real advertising spend performed during automated testing.
