# Plan entitlements

## Service

`src/lib/billing/entitlements.ts` is the server-side gate.

Examples:

| Feature key | Meaning |
|---|---|
| `max_listings` | Active property cap |
| `max_agents` | `portal_users` seats |
| `whatsapp_inbox` / `whatsapp_campaigns` | WhatsApp modules |
| `automations` | Automation engine |
| `portal_integrations` | Multi-portal module |
| `max_messages_per_month` | Usage meter |
| `report_export` | Export entitlement |
| `max_campaigns_per_month` | Campaign create cap |

## Enforcement

- Listing create (`POST /api/listings`) checks `assertCanCreateListing` → HTTP 402 + upgrade payload when over limit.
- WhatsApp campaign create checks `assertCanCreateCampaign`.
- Frontend may hide controls, but **server checks are authoritative**.

## Downgrade policy

Existing listings, leads, campaigns, and messages are **never deleted** when a plan downgrades. New creates are blocked until usage is under the new limit or the account upgrades.

## Demo dealers

Demo accounts without a paid row still resolve Growth entitlements via `ensureDemoSubscription` / demo fallback so Phases 1–6 remain usable.
