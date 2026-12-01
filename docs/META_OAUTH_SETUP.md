# Meta OAuth setup (Phase 9E Release A)

Production-oriented Facebook Login / Login for Business for Sambhal dealers. Tokens are exchanged and stored only on the server.

## Prerequisites

1. A Meta developer app with **Facebook Login** (or **Facebook Login for Business**) product.
2. App domains and Valid OAuth Redirect URIs matching your deployment.
3. AES key for credential encryption (`PORTAL_CREDENTIALS_KEY`) already used by portal integrations.
4. Dealer plan entitlement `ad_manager` enabled.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `META_APP_ID` | Yes (live) | Meta App ID |
| `META_APP_SECRET` | Yes (live) | App secret — server only; never expose to the browser |
| `META_OAUTH_REDIRECT_URI` | Recommended | Exact callback URL, e.g. `https://your.domain/api/ads/oauth/callback` |
| `APP_ORIGIN` or `NEXT_PUBLIC_APP_URL` | Fallback | Used to derive redirect URI when `META_OAUTH_REDIRECT_URI` is unset |
| `META_LOGIN_CONFIG_ID` | Optional | Login for Business configuration id (uses `config_id` instead of raw `scope`) |
| `META_GRAPH_API_VERSION` | Optional | Default `v21.0` |
| `PORTAL_CREDENTIALS_KEY` | Yes (prod) | AES-256-GCM key material for token encryption at rest |
| `META_LEAD_WEBHOOK_VERIFY_TOKEN` | Webhooks | Hub verify token for `/api/webhooks/meta/leads` |

Demo lead ingest works without Meta app credentials. Live **Connect Meta** returns `503 meta_app_not_configured` until `META_APP_ID` + `META_APP_SECRET` are set.

## Meta App Dashboard

1. Create / select the app → **Facebook Login** → Settings.
2. Add Valid OAuth Redirect URI: `{APP_ORIGIN}/api/ads/oauth/callback`.
3. Enable Client OAuth Login; keep Web OAuth Login on for dealer browser flow.
4. (Optional) Configure **Login for Business** and set `META_LOGIN_CONFIG_ID` to the configuration id. Sambhal will pass `config_id` instead of a raw scope list.
5. Add the permissions listed in `docs/META_PERMISSIONS.md` and submit App Review for Advanced Access when leaving Development mode.

## Dealer flow (implemented)

1. Dealer with `ad_manager` clicks **Connect Meta** → `POST /api/ads/oauth/start`.
2. Server creates a one-time CSRF `state` (`meta_oauth_states`, 15-minute TTL) and returns the Facebook authorize URL.
3. Meta redirects to `GET /api/ads/oauth/callback` with `code` + `state` (or `error` on cancel).
4. Server consumes state (reject reuse/expiry), exchanges code for a short-lived user token, upgrades to a long-lived token, runs `debug_token`, stores encrypted credentials on `meta_ad_connections` (tenant `account_id`).
5. Asset discovery runs best-effort; dealer selects Pages / Ad Accounts / Instagram assets, then manages leadgen webhook subscriptions.

## Security guarantees

- Access tokens never returned in API JSON or UI.
- Super Admin on the platform admin tenant cannot start OAuth into that admin account by accident.
- Entitlement check on connect / asset / webhook manage routes.
- Rate limits via `dealer_api` / `webhook` policies.
- Audit rows in `meta_integration_audit_logs` for connect, disconnect, discovery, subscribe.

## Disconnect / reconnect

- **Disconnect** clears encrypted user + page tokens, scopes, and marks status `disconnected`.
- **Reconnect Meta** restarts OAuth; expired tokens surface as health state `Expired`.

## What this release does not do

- Does not create or run advertising campaigns against Meta.
- Does not scrape Facebook/Instagram or automate browser UIs.
- Does not treat demo Page mapping as live authorization.
