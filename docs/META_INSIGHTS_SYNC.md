# Meta insights sync (Phase 9F)

## Source

Official Insights edge: `GET /act_{ad_account_id}/insights` (and object-level edges as extended).

Requested fields include spend, impressions, reach, frequency, clicks, link clicks, CTR, CPC, CPM, actions, cost_per_action_type.

## Behavior

- Live connections only — demo metrics are never mixed.
- DB-backed queue: `meta_insights_sync_jobs` (no Redis/BullMQ).
- Manual refresh: `POST /api/ads/insights` `action=refresh`.
- Pagination follows `paging.next` (capped).
- Snapshots in `meta_ad_insights_snapshots`.
- Unavailable metrics listed explicitly; missing values stay `null` (not fabricated zeros).
- Stale indicator via `insightsStale()`.

## Attribution note

Lead counts from `actions` use `lead` / `onsite_conversion.lead_grouped`. Do not sum overlapping action types (avoids double-count). Cost-per-lead only when Meta returns it.
