# Sambhal phase completion report

## Inspection findings

- New Origin project was empty; existing Sambhal portal/Supabase/n8n sources were not reachable from this session.
- Marketing site sambhalhub.in is live; property dealers marked “Coming soon”.
- Built a compatible greenfield platform with demo seed data and importable n8n JSON.

## Features completed (Phases 1–8 slice)

- Architecture docs + SQL migrations (core + CRM + growth + compat RPCs)
- Dealer onboarding wizard with resume
- Portal dashboard KPIs + charts + widgets
- Inventory CRUD with source tracking (manual/sheet/csv)
- Lead CRM (V1 operational statuses; scoring deprecated in Phase 8)
- WhatsApp inbox + human takeover + quick replies
- Automations list + n8n webhook stubs + versioned workflows
- Site visits + callbacks + quotations
- Microsite builder with 3 distinct templates
- Public search + property detail + CTAs + lead forms
- Comparisons, brochures, QR codes, campaigns, reports
- Dealer settings + usage monitoring
- Super admin dealer overview

## Database

- `migrations/001_foundation.sql`
- `migrations/002_compat_rpcs.sql` (`get_context`, `save_turn`, `sync_listings` protecting manual listings, `enforce_job_limit`)

## Known limitations

- Live Supabase / Meta WhatsApp / n8n Cloud credentials not available here — demo/PGlite mode with simulated sends.
- PDF quotation/brochure printing uses browser print / public HTML views; server PDF polish can deepen later.
- Meta Ad Manager foundations exist (demo connection + CRM lead ingest); live OAuth / Marketing API publish not production-ready.
- Dealer multi-user RBAC inside one agency is still out of scope (Phase 0). Login auth ships as one `dealer_admin` per account + one `super_admin` (see `migrations/006_auth_sessions.sql`). Agent routing availability fields are additive on `portal_users`.

## Multi-portal module (additive)

### Phase 1 — foundation (complete)

See [`docs/PHASE1_PORTAL_INTEGRATIONS.md`](./PHASE1_PORTAL_INTEGRATIONS.md).

- `/portal/integrations` dashboard for all five portals
- Common adapter interface, registry, and mock adapters
- Additive SQL + Prisma migrations (`portal_*` tables)
- Integration tests: `npm run test:portals`
- No fake live publication statuses

### Phase 2 — distribution engine (complete)

See [`docs/PHASE2_PORTAL_DISTRIBUTION.md`](./PHASE2_PORTAL_DISTRIBUTION.md).

- `/portal/distribution` preview / publish / update / delist / retry / authorized export
- DB-backed `portal_publish_jobs` worker (inline, no Redis)
- Expanded publication statuses; **Published** only after authorized confirmation
- Publication history search / filters / pagination
- Portal mappers include dealer contact where supported
- Integration tests: multi-portal, validation, disconnected, retry, duplicate publish, tenant isolation

### Phase 3 — centralized lead synchronization (complete)

See [`docs/PHASE3_PORTAL_WEBHOOKS.md`](./PHASE3_PORTAL_WEBHOOKS.md).

- Webhooks for five portals with secret/HMAC/demo auth, raw payload store, async `portal_webhook_jobs`
- Central `lead-ingest` normalization → CRM; never trusts payload `account_id`
- Email/API/poll fallbacks; Justdial email channel when webhook unsupported
- Duplicate policy: idempotent external ids; phone/email repeats keep history + indicator
- Assignment rules (round robin / manual / location / property-owner)
- CRM: portal source filter, external id, linked property, assignee, timeline, follow-ups, analytics
- Notifications for new / assignment / repeat / follow-up; DEMO samples for all portals
- Migration `010_portal_lead_sync.sql`

### Phase 4 — portal analytics & sync monitoring (complete)

See [`docs/PHASE4_PORTAL_ANALYTICS.md`](./PHASE4_PORTAL_ANALYTICS.md).

- `/portal/portal-analytics` KPIs, ranked portal comparison, Recharts charts
- `/portal/sync-monitor` connection health, publish/webhook jobs, retry, error details
- Super admin cross-tenant portal adoption KPIs on `/admin`
- Report exports: portal performance, lead source, publication history, integration errors
- Accuracy: no fabricated metrics; DEMO vs LIVE separated; published = confirmed only

### Phase 5 — production readiness & official integrations (complete)

See [`docs/PRODUCTION_READINESS.md`](./PRODUCTION_READINESS.md), [`docs/PORTAL_INTEGRATION_GUIDE.md`](./PORTAL_INTEGRATION_GUIDE.md), [`docs/PORTAL_CAPABILITY_MATRIX.md`](./PORTAL_CAPABILITY_MATRIX.md).

- Capability registry (Supported / Unsupported / Unknown) — **no portal marked production-ready**
- Encrypted credential management, rotation, connection test, audit
- Onboarding wizard `/portal/integrations/onboarding`
- Authorized XML/CSV feed generation + history (export ≠ published)
- Dead-letter jobs, token expiry alerts, env validation, PII masking helpers
- Migration `011_portal_production_readiness.sql`
- Placeholder adapters retained; Demo Mode preserved

### Phase 6 — Advanced WhatsApp CRM & lead automation (complete)

See [`docs/WHATSAPP_INTEGRATION.md`](./WHATSAPP_INTEGRATION.md), [`docs/AUTOMATION_ENGINE.md`](./AUTOMATION_ENGINE.md), [`docs/LEAD_FOLLOWUP_WORKFLOW.md`](./LEAD_FOLLOWUP_WORKFLOW.md).

- Meta WhatsApp Cloud API config/onboarding (`/portal/whatsapp`) with encrypted credentials, connection test, token expiry monitoring
- Advanced inbox: statuses, assignment, labels, notes, attachments metadata, delivery status, retry, search/filters, polling realtime
- Consent-gated lead welcome + DB-backed automation job engine (dedupe, retry, history)
- Smart follow-ups (`/portal/follow-ups`) from real CRM activity
- Property recommendation + WhatsApp share via microsite URLs
- WhatsApp campaign queue: consent, opt-out, rate limit, honest demo/live delivery
- Site visit confirmation / reminder / completion hooks
- WhatsApp analytics with demo vs live separation
- Migration `012_whatsapp_crm_automation.sql`
- Tests: `npm run test:whatsapp`

### Phase 7 — SaaS subscription, billing & dealer onboarding (complete)

See [`docs/SAAS_SUBSCRIPTIONS.md`](./SAAS_SUBSCRIPTIONS.md), [`docs/BILLING_INTEGRATION.md`](./BILLING_INTEGRATION.md), [`docs/PLAN_ENTITLEMENTS.md`](./PLAN_ENTITLEMENTS.md).

- Public `/pricing`, `/register`, `/onboarding`, `/billing/*`, `/terms`, `/privacy`
- Configurable plans (Starter / Growth / Business / Enterprise) via admin
- Razorpay checkout + signed verify + webhook idempotency (demo mode without keys)
- Entitlements with server-side limits; downgrade-safe (no silent data deletion)
- `/portal/billing` usage + invoices; `/admin/billing` MRR/ARR, plans, subscribers
- Migration `013_saas_subscriptions_billing.sql`
- Tests: `npm run test:billing`

### Phase 8 — Real-estate vertical alignment (complete)

See:

- [`PRODUCT_V1_SCOPE.md`](./PRODUCT_V1_SCOPE.md)
- [`MULTI_BRAND_ARCHITECTURE.md`](./MULTI_BRAND_ARCHITECTURE.md)
- [`LEAD_CRM_WORKFLOW.md`](./LEAD_CRM_WORKFLOW.md)
- [`WHATSAPP_BOT_ARCHITECTURE.md`](./WHATSAPP_BOT_ARCHITECTURE.md)
- [`AGENT_ROUTING.md`](./AGENT_ROUTING.md)
- [`AD_MANAGER_INTEGRATION.md`](./AD_MANAGER_INTEGRATION.md)
- [`DPDP_PRIVACY_READINESS.md`](./DPDP_PRIVACY_READINESS.md)

**Deliverables**

- V1 product scope locked to property dealers; EdTech, fitness, events-as-vertical, and lead scoring explicitly out of scope
- Multi-brand data model: Tenant → Brands → Projects → Properties; `brand_id` / `project_id` on listings and leads; `brand_microsite_settings` without breaking `/site/[slug]` URLs
- Operational lead statuses + timeline/source fields; scoring stubbed (historical score columns unused)
- WhatsApp bot control (`BOT_ACTIVE` / `HUMAN_TAKEOVER`), tenant prompts, inventory-truth replies, optional OpenAI, token/rate limits, Hindi/English/Hinglish
- Agent availability + round-robin / workload / weighted / manual routing with queue fallback and `agent_assignment_events`
- Meta Ad Manager foundations: server-side tokens, demo/live modes, campaign drafts, lead ingest into CRM with consent (no fabricated spend)
- Inventory CSV import preview/confirm jobs; feature governance overrides (`account_feature_overrides`, `feature_access_history`)
- DPDP scaffolding: `consent_records`, `communication_preferences`, opt-out, `data_retention_policies`, `privacy_audit_logs` — no profiling
- Migration: `migrations/014_phase8_real_estate_vertical.sql`
- Tests: `npm run test:phase8` (`src/lib/__tests__/phase8.integration.test.ts`)

**UI note:** Portal visual redesign is owned by **Naman Rampal / Claude**; Phase 8 completion refers to backend/schema/API behavior documented above.

**Remaining production blockers (honest)**

- Meta OAuth / live Marketing API publish and insights sync not production-ready
- OpenAI replies require a configured `OPENAI_API_KEY` (heuristic fallback otherwise)
- Custom domain DNS/TLS for microsites not automated/production-complete

### Phase 9 — Manual subscriptions & tenant entitlements (addition complete; platform readiness open)

See:

- [`PHASE9_REPORT.md`](./PHASE9_REPORT.md)
- [`PHASE9_PRODUCTION_READINESS.md`](./PHASE9_PRODUCTION_READINESS.md)
- [`SUBSCRIPTION_MANAGEMENT.md`](./SUBSCRIPTION_MANAGEMENT.md)
- [`TENANT_FEATURE_ENTITLEMENTS.md`](./TENANT_FEATURE_ENTITLEMENTS.md)

**Deliverables (subscription addition)**

- Dealer subscription requests (pending → under_review → approved/rejected/cancelled) without auto-activating features
- Super Admin request queue, manual payment verification, approve/reject with start/expiry
- Tenant feature overrides: inherit / enable / disable / numeric limits / temporary `expires_at`
- Central service: `canUseFeature`, `getFeatureLimit`, `checkFeatureLimit`, `getTenantEntitlements`
- Lifecycle: pending_approval, active, expiring_soon, expired, suspended, cancelled — data preserved
- Audit: `subscription_audit_logs` + expanded `feature_access_history`
- Migration: `migrations/015_phase9_manual_subscriptions.sql` (applied via `npm run migrate` on Postgres)
- Tests: `npm run test:phase9`; HTTP verify `scripts/verify-phase9-api.ts`

**Still open (platform production-readiness)**

- Full auth/tenant isolation security audit beyond smoke tests
- Global API rate limiting
- Automated DB backup/restore drills
- Unified background-job recovery SLOs
- Production monitoring/logging
- Performance/load testing
- DPDP operational playbooks
- Hosted deployment certification

### Later slices (not Phase 8 exit criteria)

- Live partner API adapters after official docs + credentials + authorized testing
- Partner-specific signature schemes beyond shared secret / HMAC
- Live Meta Ads OAuth cutover and Marketing API campaign publish
- Automated retention purge workers (policies exist; `auto_delete_enabled` defaults false)

### Pre-merge verification gates

1. All three demo dealers continue working.
2. Aura Estates property never appears in NestFind inventory or portal integrations.
3. Existing `/site/[slug]` microsites, QR links, and enquiry forms continue working.
4. Portal leads resolve only to a verified tenant; duplicates keep enquiry history without cross-tenant merge.
5. Portal analytics and sync monitor remain account-scoped for dealers; only `/admin` shows cross-tenant aggregates.
6. No portal reports Connected/production-ready without verified live API testing.
7. WhatsApp never reports delivered/read for demo_simulated messages; live Connected only after Graph API test.
