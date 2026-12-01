# Lead CRM workflow (V1)

## Operational statuses

V1 uses **operational pipeline statuses only** — no hot/warm/cold labels and no score computation.

Defined in `src/lib/crm/lead-statuses.ts` / enforced in migration `014`:

| Status | Label |
|---|---|
| `new` | New |
| `contacted` | Contacted |
| `interested` | Interested |
| `site_visit_scheduled` | Site Visit Scheduled |
| `follow_up_required` | Follow-up Required |
| `converted` | Converted |
| `lost` | Lost |

Legacy statuses remain readable on historical rows (`qualified`, `site_visit_completed`, `negotiation`, `quotation_sent`, `not_interested`, `opted_out`). New writes go through `normalizeLeadStatus()`, which maps e.g. `qualified` → `interested`, `not_interested`/`opted_out` → `lost`.

## No scoring

- `computeLeadScore()` is a deprecated stub that always returns `score: 0`, `score_label: "cold"`, explanation “Lead scoring disabled in Version 1”.
- Columns `leads.score`, `score_label`, `score_explanation` are **retained unused** for possible later buyer-intelligence work under separate legal review.
- Product UI and Phase 8 tests assert scores are not meaningfully computed.

Follow-up ranking elsewhere must not invent buyer-intent probability; Phase 8 CRM product surface is status + activity driven.

## Timeline activities

Lead history is stored in `lead_activities` (`activity_type`, `body`, optional `meta`, timestamps). Typical writers:

| Source | Example activity types |
|---|---|
| Manual / portal CRM | `created`, `contact`, `status_change`, notes |
| Portal lead ingest | `portal_enquiry`, `assignment`, repeat indicators |
| Meta Ads ingest | `created`, `source_attribution` |
| Automations | welcome / follow-up activity rows |

Timeline is account-scoped (`account_id` + `lead_id`). Cross-tenant merge is never performed.

## Sources

Normalized sources (`LEAD_SOURCES` / `normalizeLeadSource`):

`website`, `whatsapp`, `meta_ads`, `facebook`, `instagram`, `99acres`, `housing`, `magicbricks`, `justdial`, `nobroker`, `manual`, `callback`, `site_visit`, `quotation`, `campaign`

Phase 8 also stores:

- `source_channel` — e.g. `meta_ads`
- `source_detail` — form/ad identifiers or free-text detail
- Optional `brand_id` / `project_id` for brand/project attribution
- `whatsapp_consent` boolean (separate from general `consent`)

## Related flows

- Smart follow-ups and welcome automations: [`LEAD_FOLLOWUP_WORKFLOW.md`](./LEAD_FOLLOWUP_WORKFLOW.md)
- Portal webhook ingest: [`PHASE3_PORTAL_WEBHOOKS.md`](./PHASE3_PORTAL_WEBHOOKS.md)
- Meta Ads → CRM: [`AD_MANAGER_INTEGRATION.md`](./AD_MANAGER_INTEGRATION.md)
- Consent / opt-out: [`DPDP_PRIVACY_READINESS.md`](./DPDP_PRIVACY_READINESS.md)

## UI ownership

Lead CRM visual redesign is owned by **Naman Rampal / Claude**. Backend statuses and sources above are authoritative for V1.
