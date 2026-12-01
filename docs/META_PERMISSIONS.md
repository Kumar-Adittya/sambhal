# Meta permissions (Phase 9E Release A)

Scopes requested by Sambhal are taken from Meta’s Lead Ads / Page `subscribed_apps` documentation. Do not invent additional scopes in app code without updating this document and verifying against Meta docs.

Default Graph version: `v21.0` (`META_GRAPH_API_VERSION`).

## Requested OAuth scopes

Configured in `src/lib/ads/graph.ts` as `META_OAUTH_SCOPES`:

| Permission | Why Sambhal requests it |
| --- | --- |
| `ads_management` | Required by Meta for leadgen Page app install / Lead Ads workflows |
| `ads_read` | Read ad account metadata during asset discovery |
| `business_management` | List Business portfolios (`/me/businesses`) when granted |
| `leads_retrieval` | Retrieve lead payloads after webhook notification |
| `pages_show_list` | List Facebook Pages the user manages (`/me/accounts`) |
| `pages_read_engagement` | Required alongside leadgen webhook install |
| `pages_manage_metadata` | Subscribe/unsubscribe Page `subscribed_apps` |
| `pages_manage_ads` | Page advertising task support for Lead Ads retrieval paths |

When `META_LOGIN_CONFIG_ID` is set, Login for Business supplies permissions via that configuration instead of the raw `scope` query parameter. Keep the config aligned with this table.

## Required for healthy Lead Ads connection

`REQUIRED_LEADGEN_SCOPES` (missing any → health `Permission Required`):

- `leads_retrieval`
- `pages_show_list`
- `pages_manage_metadata`
- `pages_read_engagement`
- `ads_management`

Source: [Webhooks for Leads](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen/) — Page install requires a Page access token from a person who can **ADVERTISE** on the Page, plus the permissions above.

## Instagram

Instagram professional (Business/Creator) accounts are discovered only when linked to a Facebook Page (`instagram_business_account` on `/me/accounts`). Sambhal does **not** assume every Instagram account is eligible for every advertising workflow. Dealers explicitly select Instagram assets after discovery.

## App Review

Development mode: app roles can authorize and test.

Production / customers outside app roles: request **Advanced Access** for the permissions above via Meta App Review. Until approved:

- OAuth may succeed for testers only.
- Live dealers will see permission or authorization failures — surface honestly; do not fabricate connected assets.

## Token types

1. Short-lived user token from code exchange.
2. Long-lived user token via `fb_exchange_token` grant.
3. Page access tokens from `/me/accounts` — encrypted per asset for `subscribed_apps` calls.

Never log or return raw tokens. Audit logs store `credentials_hint` only.
