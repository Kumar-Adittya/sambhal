# WhatsApp Inbox — Functional Implementation Report

**Date:** 2026-12-05  
**Branch:** `main`  
**Scope:** End-to-end functional wiring of the existing WhatsApp Inbox UI (no redesign)

---

## Verdicts

| Gate | Result |
|------|--------|
| CODE IMPLEMENTATION | **PASS** |
| TESTING | **PASS** |
| STAGING | **BLOCKED** |
| PRODUCTION | **BLOCKED** |

Staging remains blocked per [`docs/campaigns/STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](../campaigns/STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md) (host, Postgres, secret manager, provider credentials unavailable in agent environment). Production requires explicit authorization after staging verification — not performed.

---

## Existing components reused

- [`src/app/(portal)/portal/inbox/page.tsx`](../../src/app/(portal)/portal/inbox/page.tsx) — shell, status refresh form, layout
- [`src/app/(portal)/portal/inbox/threads-panel.tsx`](../../src/app/(portal)/portal/inbox/threads-panel.tsx) — conversation list chrome, filter pills, search input, load more
- [`src/app/(portal)/portal/inbox/inbox-client.tsx`](../../src/app/(portal)/portal/inbox/inbox-client.tsx) — header actions, composer, timeline
- [`src/app/(portal)/portal/inbox/inbox-compose-modals.tsx`](../../src/app/(portal)/portal/inbox/inbox-compose-modals.tsx) — Templates / Brochures / Quotes modals
- [`src/app/(portal)/portal/inbox/inbox-lead-modal.tsx`](../../src/app/(portal)/portal/inbox/inbox-lead-modal.tsx) — lead details dialog
- [`src/app/api/inbox/route.ts`](../../src/app/api/inbox/route.ts) — PATCH conversation actions
- [`src/app/api/webhooks/whatsapp/route.ts`](../../src/app/api/webhooks/whatsapp/route.ts) — Meta webhook verify + inbound
- [`src/lib/whatsapp/cloud-api.ts`](../../src/lib/whatsapp/cloud-api.ts), handover, agent-routing, opt-out helpers

No new inbox page; no layout/color/typography redesign.

---

## Components connected to APIs

| UI control | Backend |
|------------|---------|
| Conversation list / filters / status / search | `searchConversations` via SSR + `GET /api/inbox` load-more |
| Load more threads | `GET /api/inbox?offset=` |
| Load older messages | `GET /api/inbox/messages` |
| Take over / Release | `PATCH` takeover/release + audit |
| Mark read / Follow-up / Status | `PATCH` + `conversation_audit_events` |
| Assign agent (More menu) | `PATCH` assign (tenant-scoped portal_users) |
| Templates modal | `listInboxTemplates` / `GET /api/inbox/templates` (WA approved + quick replies) |
| Brochures modal | `GET /api/inbox/brochures` server search/filter/pagination |
| Quotes modal | `GET /api/inbox/quotations` server search/filter/pagination |
| Attach | `POST /api/inbox/upload` → opaque `GET /api/inbox/files/[token]` |
| Send / Add to preview | Composer draft merge; send only on Send; draft preserved on failure |
| Internal note | `PATCH` note with `created_by_user_id`; never sent to WhatsApp |
| Lead details / Open lead | Modal + `/portal/leads/[id]` when `lead_id` present |
| Realtime | Controlled 8s `router.refresh()` polling (no Socket.io) |

---

## APIs created or modified

**Modified**

- `GET/PATCH /api/inbox` — server-side filter/search/pagination/counts; reply lifecycle (pending → dispatch → status); care window / consent / opt-out; brochure & quotation ownership; audit events; agents listing
- `POST /api/inbox/upload` — stores attachment in `inbox_attachments`, returns opaque URL

**Created**

- `GET /api/inbox/messages`
- `GET /api/inbox/brochures`
- `GET /api/inbox/quotations`
- `GET /api/inbox/templates`
- `GET /api/inbox/files/[token]` (authenticated, account-scoped)

**Helpers**

- `src/lib/inbox/queries.ts`
- `src/lib/inbox/compliance.ts`
- `src/lib/inbox/audit.ts`
- `src/lib/inbox/attachments.ts` (existing, reused)

---

## Database changes

Migration: [`migrations/024_inbox_functional_wiring.sql`](../../migrations/024_inbox_functional_wiring.sql)  
Prisma mirror: `prisma/migrations/20261205220000_inbox_functional_wiring/`

- `conversation_audit_events` (assignment/status/follow-up/reply history)
- `inbox_attachments` (tokenized secure media storage)
- `conversation_messages.created_by_user_id`
- Indexes: conversation activity/status/unread; unique partial `(account_id, provider_message_id)`; brochure/quotation/listing filter indexes

No billing history altered; no destructive data deletes.

---

## WhatsApp integration status

| Capability | Status |
|------------|--------|
| Webhook challenge + signature | Existing; retained |
| Inbound create/update conversation + unread | Existing; retained |
| Provider message idempotency | App check + unique index |
| Delivery status updates | Existing; retained |
| Outbound text | Existing `sendWhatsAppText` |
| Outbound media (PDF/image) | Existing `sendWhatsAppMedia` + resolved attachment tokens |
| Opt-out | Enforced on inbox reply |
| Lead consent | Rechecked when `lead_id` present |
| 24h care window | Enforced in live mode; approved `wa_message_templates` required outside window; demo may compose free-form |
| Live messaging enablement | **Not enabled** without separate provider approval |

Demo inbox seed (`ensureInboxDemoData`) runs **only** when `account.is_demo`.

---

## Brochure and quotation functionality

- Server-side search (property name/code, project, brand/builder, locality/city, listing/brochure id)
- Filters: property type, location, project, BHK, price range, availability (brochures); status/date/amount (quotations)
- Pagination + selection persistence across pages
- Ownership validation before send (`assertBrochuresOwned` / `assertQuotationsOwned`)
- Insert into draft only — never auto-send

---

## Security changes

- Tenant isolation on all new queries (`account_id`)
- Authenticated attachment download (no public storage URLs)
- Cross-tenant brochure/quotation ID rejection
- Opt-out / consent / care-window fail-closed for live send
- Audit trail for agent actions
- Demo seed gated off non-demo accounts

---

## Tests and results

| Suite | Result |
|-------|--------|
| `npm run test:whatsapp` (includes inbox functional + scale) | **PASS** (23 tests) |
| Inbox functional suite alone | **PASS** (11 tests) |
| `npm run test:communications` | **PASS** |
| `npm run test:billing` | **PASS** |
| `npx tsc --noEmit` | **PASS** |
| `npm run build` | **PASS** (compile + TS finished; sandbox `kill EACCES` noise after finalize) |

Coverage highlights: conversation search/filter/pagination, tenant isolation, message paging, brochure/quotation ownership, attachment mime + token store, care window / opt-out, takeover/release audit, soft scale pagination budget.

Optional heavy seed: `RUN_INBOX_SCALE=1` expands synthetic conversations in the scale suite.

---

## Performance findings

- Conversation/brochure/quotation list paths are paged (default 20–50); soft budget &lt; 5s on demo seed.
- Full 10k×4 catalog seed not executed in CI (opt-in via `RUN_INBOX_SCALE`); indexes added to support large tenants.
- Frontend no longer loads entire brochure/quotation catalogs into SSR props (initial page only; modals fetch).

---

## Deployment status

| Environment | Status | Notes |
|-------------|--------|-------|
| Code on `main` | Ready to push | Implementation complete |
| Staging | **BLOCKED** | Missing HTTPS host, staging Postgres, secret manager, provider credentials |
| Production | **BLOCKED** | Requires staging PASS + backup + migration verification + explicit authorization; live WhatsApp not enabled |

---

## Remaining blockers

1. Staging infrastructure (host, DB, secrets) — see staging handoff doc  
2. **Live Meta send/receive evidence** — see [`META_LIVE_STAGING_VERIFICATION.md`](./META_LIVE_STAGING_VERIFICATION.md) (**BLOCKED**)  
3. Meta App Review / Embedded Signup `config_id` when using Connect with Meta  
4. Explicit production deploy authorization  
5. Optional: Socket.io realtime (currently polling); inbound media download from Graph  
6. Optional: campaign/automation Graph template send (inbox path is template-correct)

Meta live code path (template send, sync, webhook harden, Embedded Signup UI): [`META_LIVE_GAP_REPORT.md`](./META_LIVE_GAP_REPORT.md).

---

## Final summary

The existing WhatsApp Inbox UI is connected to tenant-scoped Postgres queries, catalog search APIs, secure attachments, audit history, and WhatsApp send/webhook paths with compliance gates — including Graph `type: template` outside the care window and Meta template sync. Automated fixture tests cover signature, template upsert, and care-window gates; staging PASS still requires real Meta test-number evidence.
