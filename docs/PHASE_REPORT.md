# Sambhal phase completion report

## Inspection findings

- New Origin project was empty; existing Sambhal portal/Supabase/n8n sources were not reachable from this session.
- Marketing site sambhalhub.in is live; property dealers marked “Coming soon”.
- Built a compatible greenfield platform with demo seed data and importable n8n JSON.

## Features completed (Phases 1–7 slice)

- Architecture docs + SQL migrations (core + CRM + growth + compat RPCs)
- Dealer onboarding wizard with resume
- Portal dashboard KPIs + charts + widgets
- Inventory CRUD with source tracking (manual/sheet/csv)
- Lead CRM + scoring engine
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
- Meta Ads API intentionally not wired (future-ready).
- Dealer multi-user RBAC inside one agency is still out of scope (Phase 0). Login auth ships as one `dealer_admin` per account + one `super_admin` (see `migrations/006_auth_sessions.sql`).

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

### Later slices (not Phase 7 exit criteria)

- Live partner API adapters after official docs + credentials + authorized testing
- Partner-specific signature schemes beyond shared secret / HMAC
- Phase 8+ modules (not started)

### Pre-merge verification gates

1. All three demo dealers continue working.
2. Aura Estates property never appears in NestFind inventory or portal integrations.
3. Existing `/site/[slug]` microsites, QR links, and enquiry forms continue working.
4. Portal leads resolve only to a verified tenant; duplicates keep enquiry history without cross-tenant merge.
5. Portal analytics and sync monitor remain account-scoped for dealers; only `/admin` shows cross-tenant aggregates.
6. No portal reports Connected/production-ready without verified live API testing.
7. WhatsApp never reports delivered/read for demo_simulated messages; live Connected only after Graph API test.
