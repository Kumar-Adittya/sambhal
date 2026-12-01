# Product V1 scope — real-estate vertical

## In scope (Version 1)

Sambhal V1 is a **multi-tenant operating system for Indian property dealers** only. One tenant (`accounts`) may operate one or more brands, projects, and property listings under that dealer account.

Core V1 capabilities implemented in Phase 8 (and earlier portal phases):

- Multi-brand hierarchy: Tenant → Brands → Projects → Properties (`listings`)
- Inventory CRM with CSV import/export preview + confirm
- Lead CRM with **operational statuses** (no temperature / intent scoring)
- WhatsApp inbox, bot control modes (`BOT_ACTIVE` / `HUMAN_TAKEOVER`), agent routing
- Meta Ad Manager foundations (demo-first connection + lead ingest into CRM)
- Portal distribution / lead sync modules from prior phases (99acres, Housing, Magicbricks, Justdial, NoBroker)
- Microsites under preserved `/site/[slug]` URLs, with brand-scoped settings alongside account-level settings
- Plan entitlements and per-tenant feature overrides (`multi_brand`, `whatsapp_bot`, `ad_manager`, etc.)
- DPDP-oriented consent ledger, communication preferences, retention policy rows, privacy audit logs

## Explicitly out of scope for V1

| Area | Status |
|---|---|
| **EdTech** vertical (courses, cohorts, student CRM) | Out of scope |
| **Fitness** vertical (gyms, memberships, class booking) | Out of scope |
| **Events V1** (ticketing, attendee journeys as a product vertical) | Out of scope — website/`campaign_events` analytics rows are not an events product |
| **Lead scoring / hot-warm-cold / buyer-intent probability** | Out of scope — scoring engine stubbed; historical `leads.score*` columns retained unused |
| Cross-vertical “Sambhal for any business” packaging | Deferred |
| Live Meta Ads OAuth production cutover | Not claimed ready — foundations only |
| OpenAI as a required dependency | Optional — bot works with heuristic replies when `OPENAI_API_KEY` is absent |
| Custom domain DNS/TLS automation for microsites | Not production-complete |

## Product decisions locked in Phase 8

1. **Vertical focus:** Property dealers (sale/rent inventory, site visits, quotations, WhatsApp enquiry handling).
2. **No lead scoring in UI or application writes** — pipeline uses operational statuses from `src/lib/crm/lead-statuses.ts`.
3. **Inventory is the source of truth** for bot answers — prices/availability must come from listings/projects, never invented.
4. **Honesty for integrations:** Meta Ad Manager and OpenAI are optional/demo-capable; the product must not claim live Graph/LLM success without credentials and successful tests.
5. **UI visual redesign** is owned separately by **Naman Rampal / Claude** — Phase 8 backend docs do not redefine portal visual language.

## Related docs

- [`MULTI_BRAND_ARCHITECTURE.md`](./MULTI_BRAND_ARCHITECTURE.md)
- [`LEAD_CRM_WORKFLOW.md`](./LEAD_CRM_WORKFLOW.md)
- [`WHATSAPP_BOT_ARCHITECTURE.md`](./WHATSAPP_BOT_ARCHITECTURE.md)
- [`AGENT_ROUTING.md`](./AGENT_ROUTING.md)
- [`AD_MANAGER_INTEGRATION.md`](./AD_MANAGER_INTEGRATION.md)
- [`DPDP_PRIVACY_READINESS.md`](./DPDP_PRIVACY_READINESS.md)
- [`PHASE_REPORT.md`](./PHASE_REPORT.md)
