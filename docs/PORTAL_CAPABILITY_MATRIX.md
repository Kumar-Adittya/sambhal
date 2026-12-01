# Portal Capability Matrix

**Phase 5 — honest status.** No portal is production-ready based on mock/demo tests.

| Capability | 99acres | Housing.com | Magicbricks | Justdial | NoBroker |
|---|---|---|---|---|---|
| property_publish | Unknown | Unknown | Unknown | Unsupported | Unknown |
| property_update | Unknown | Unknown | Unknown | Unsupported | Unknown |
| property_delist | Unknown | Unknown | Unknown | Unsupported | Unknown |
| lead_webhook | Supported* | Supported* | Supported* | Unsupported | Supported* |
| lead_api | Unsupported | Unknown | Unknown | Unknown | Unsupported |
| lead_email | Supported | Unsupported | Supported | Supported | Supported |
| xml_feed | Supported† | Unsupported | Unsupported | Unsupported | Unsupported |
| csv_export | Supported† | Supported† | Supported† | Supported† | Supported† |

\* Sambhal inbound webhook **receiver** is implemented. Partner must authorize push + signature scheme.  
† Sambhal can **generate** authorized export files. That is not a live portal publication.

## Legend

- **Supported** — Implemented in Sambhal for authorized use (receiver/export/ingest).
- **Unsupported** — Not assumed for this portal in Sambhal’s integration model.
- **Unknown** — May exist via partner programs; **official docs not verified** in this repository.

## Adapter class

All five adapters are **`placeholder`**. `production_ready: false` for every portal.

## Required credentials (typical)

| Portal | Common fields |
|---|---|
| 99acres | feed_username, feed_password, account_id, webhook_secret |
| Housing.com | client_id, client_secret, api_key, webhook_secret |
| Magicbricks | api_key, client_id, client_secret, account_id, webhook_secret |
| Justdial | account_label (CSV); optional api_key |
| NoBroker | api_key, account_id, webhook_secret |

## Approvals

Most publish/lead-API capabilities remain **`approval_status: pending`** until a partner confirms access in writing and a live authenticated call succeeds.

Source of truth in code: `src/lib/integrations/portals/capability-registry.ts`.
