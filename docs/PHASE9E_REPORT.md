# Phase 9E Release A — Meta OAuth & account integration foundation

## Summary

Release A adds dealer-facing Meta (Facebook / Instagram) OAuth, encrypted tenant-scoped credential storage, asset discovery/selection, leadgen webhook subscription management, integration health states, audit logging, and documentation — without starting advertising campaigns (Release B) and without breaking existing demo Meta lead capture.

## Implemented

| Area | Details |
| --- | --- |
| OAuth | `POST /api/ads/oauth/start`, `GET /api/ads/oauth/callback`, CSRF state table, code→token + long-lived exchange, `debug_token` scope validation |
| Encryption | AES-GCM via `PORTAL_CREDENTIALS_KEY` (`token-crypto.ts`); legacy base64 readable |
| Assets | Discover businesses, Pages, ad accounts, IG (via Page), lead forms; select + persist `meta_ad_assets` |
| Webhooks | Verify GET; signature on POST when secret set; Page `subscribed_apps` subscribe/unsubscribe; status tracking |
| Health | Not Connected / Connected / Permission Required / Expired / Disconnected / Error (+ demo labeling) |
| Security | Entitlement `ad_manager`, dealer session scoping, rate limits, audit log, no token in API responses |
| Demo | Demo Page mapping + demo lead ingest preserved; clearly labeled; no fabricated live assets/subscriptions |
| Schema | `migrations/016_phase9e_meta_oauth.sql` |
| Docs | `META_OAUTH_SETUP.md`, `META_PERMISSIONS.md`, `META_WEBHOOK_SETUP.md`, this report |

## Locally verified

- Unit: OAuth state consume/reuse/expiry, token encrypt/decrypt, webhook HMAC, CSRF exempt for OAuth callback.
- Integration: encrypted storage, expired health, demo vs live, tenant isolation on assets, duplicate lead events, disconnect clears tokens.
- Existing Phase 8 / journeys Meta ingest tests retained.
- Lint + production build (run in this release).

## Requires Meta app configuration

- `META_APP_ID`, `META_APP_SECRET`
- OAuth redirect URI registered
- Webhook callback URL + verify token
- App-level Page `leadgen` subscription
- `PORTAL_CREDENTIALS_KEY` in production

## Requires Meta App Review

- Advanced Access for production dealers outside app roles for Lead Ads permissions listed in `META_PERMISSIONS.md`.
- Until approved, only Development-mode roles can complete a full live connection.

## Remains blocked / out of scope (Release B+)

- Creating/running Meta advertising campaigns.
- Automated spend sync / Insights dashboards as production truth.
- Instagram-only advertising workflows that Meta does not expose via the same Page leadgen path.
- Distributed (Redis) rate-limit store for multi-instance webhook bursts (documented limitation of in-memory limiter).

## Strict rules followed

- Official Graph / Login APIs only; scopes from Meta Lead Ads docs.
- No scraping or browser automation of Facebook/Instagram.
- No deploy as part of this phase.
- Existing `/api/webhooks/meta/leads` lead attribution preserved and extended (signature + asset lookup).
