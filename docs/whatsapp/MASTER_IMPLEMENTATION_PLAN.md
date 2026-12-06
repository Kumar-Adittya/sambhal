# Sambhaal WhatsApp Master Implementation Plan

**Phase:** 0 planning artifact  
**Date:** 2026-12-06  
**Code baseline (audit):** `3159b59`  
**Phase 0 docs:** `2910ab6` (+ tracker SHA note `96c91a0`)  
**Companion:** [MASTER_ARCHITECTURE_AUDIT.md](./MASTER_ARCHITECTURE_AUDIT.md) · [MASTER_IMPLEMENTATION_TRACKER.md](./MASTER_IMPLEMENTATION_TRACKER.md)

---

## 0. Governing rules

1. Extend existing WhatsApp modules; do not rebuild Inbox, Bot, Campaigns, Wallet, or Cloud API.  
2. No credential overwrite; preserve manual tenants.  
3. Never silent template → free-form text.  
4. Never mark Meta App Review / Tech Provider / Live Certified from local config alone.  
5. Never deploy without explicit authorization (Phase 14).  
6. One high-risk phase at a time; pass TypeScript + relevant tests before declaring phase complete.  
7. Canonical DB path remains `migrations/*.sql` until Prisma models catch up.  
8. After Phase 0, wait for plan review before coding Phase 1+.

---

## 1. Target architecture (logical)

```mermaid
flowchart LR
  subgraph central [Sambhaal Central]
    MetaApp[Meta Developer App]
    Webhook["/api/webhooks/whatsapp"]
    AdminMeta[Admin Communications Meta]
    Gateway[WA Gateway cloud-api]
  end
  subgraph tenantA [Tenant A]
    ConnA[wa_connections]
    PhoneA[wa_phone_numbers]
    InboxA[Inbox / Bot / Campaigns]
  end
  subgraph tenantB [Tenant B]
    ConnB[wa_connections]
    PhoneB[wa_phone_numbers]
    InboxB[Inbox / Bot / Campaigns]
  end
  MetaApp --> Webhook
  Webhook --> Gateway
  Gateway --> ConnA
  Gateway --> ConnB
  ConnA --> PhoneA
  ConnB --> PhoneB
  PhoneA --> InboxA
  PhoneB --> InboxB
  AdminMeta --> MetaApp
```

Tenant UX: Settings → Integrations → WhatsApp → **Connect with Meta** → automatic asset discovery, subscribe, health, template sync.

---

## 2. Phase plan

### Phase 0 — Audit & baseline (this delivery)

| Item | Detail |
|------|--------|
| Deliverables | `MASTER_ARCHITECTURE_AUDIT.md`, this plan, tracker |
| Code changes | None |
| Exit | Docs reviewed; baseline recorded |

### Phase 1 — Super Admin Meta platform

**Goal:** Configure and monitor Sambhaal’s central Meta integration without exposing secrets.

| Area | Approach |
|------|----------|
| Routes | Add `/admin/communications/meta` (overview), `/meta/webhooks`, `/meta/tenants` — reuse design system from `/admin/whatsapp` |
| Status model | Explicit enums: `NOT_CONFIGURED`, `CONFIGURED`, `BUSINESS_VERIFICATION_PENDING`, `BUSINESS_VERIFIED`, `APP_REVIEW_PENDING`, `ACCESS_VERIFICATION_PENDING`, `TECH_PROVIDER_READY`, `CONNECTION_ERROR`, `PRODUCTION_ENABLED` — **manual/ops-asserted** for Meta approval states; never auto-complete from env |
| Config | Server-only store for App ID/Secret, ES config id, Graph version, webhook verify token, callback URL display; mask secrets in GET |
| Health | Extend `staging-readiness.ts` / `getWhatsAppAdminHealthReport` |
| Actions | Diagnostics, request reauth flag, suspend/disconnect with confirm + audit — never silent delete |

**Primary files:**  
`src/app/(admin)/admin/communications/meta/**`, `src/app/api/admin/whatsapp/**` (extend), `src/lib/whatsapp/staging-readiness.ts`, admin layout nav.

**Regression risks:** Secret leakage in JSON; confusing “configured” with “Meta approved”.

### Phase 2 — Tenant self-service UI

**Goal:** Self-service Connect with Meta; keep manual path as advanced/support.

| Area | Approach |
|------|----------|
| Routes | Add `/portal/settings/integrations/whatsapp` that reuses or redirects to enhanced `/portal/whatsapp` |
| States | Not Connected → Connecting → Authorization Pending → Business/Phone setup → Webhook Pending → Connected / Error / Reauth / Suspended |
| ES UX | Capture Meta `sessionInfo` messages; stop requiring manual WABA/phone for happy path |
| Manual | Collapse behind “Advanced / Support” with entitlement or support role |
| Multi-account UI | Show placeholders until Phase 4 schema; do not overwrite existing connection when “Add another” is disabled |

**Primary files:**  
`wa-onboarding-form.tsx`, `portal/whatsapp/page.tsx`, portal settings/nav, feature flags.

**Regression risks:** Breaking existing connected dealers’ setup page.

### Phase 3 — Embedded Signup backend completion

**Goal:** Complete start/complete; stop trusting frontend asset IDs.

| Step | Implementation |
|------|----------------|
| State | Keep single-use/expiry; add feature gate + rate limit |
| Assets | Prefer Meta session payload + Graph discovery; verify token can manage WABA/phone |
| Persist | `saveWaCloudConfig` without clobbering unrelated fields; optional connection_id after Phase 4 |
| Post-connect | Auto `subscribeWabaWebhookApps`, `registerWhatsAppCloudNumber` when needed, `testWaConnection`, `syncWaTemplates` |
| Lifecycle | Persist intermediate statuses until CONNECTED criteria met |
| Token | Persist `expires_in` / metadata; never return token to browser |

**Primary files:**  
`src/lib/whatsapp/embedded-signup.ts`, `embedded-signup/*/route.ts`, optionally mirror Ads `debug_token` patterns from `src/lib/ads/oauth.ts`.

**Tests:** New unit/integration for state reuse, expiry, asset rejection, happy-path mock Graph.

**Regression risks:** Manual tenants without ES; Graph API shape changes.

### Phase 4 — Additive multi-tenant connection schema

**Goal:** `tenant → connection → WABA → phones` without dropping production data.

**Migration strategy (additive):**

1. Create `wa_connections`, `wa_phone_numbers`, `wa_connection_credentials` (names follow existing `wa_*` convention), `wa_onboarding_sessions` (or extend `whatsapp_oauth_states`), `wa_connection_audit_events`, `wa_webhook_events`.  
2. Backfill from `account_wa` + `wa_credentials` (one connection, one phone, `is_default=true`).  
3. Keep legacy columns populated (dual-write) until Phase 5 readers switch.  
4. Enforce unique live `phone_number_id` globally.  
5. Do **not** drop `account_wa.account_id` unique in the same migration.

**Files:** `migrations/03x_wa_multi_connection.sql` (+ Prisma mirror if required), seed/backfill script tests.

**Regression risks:** Broken webhook mapping during dual-read; duplicate phone conflicts on backfill.

### Phase 5 — Central WhatsApp gateway (`complete` in combined 4.2.1–9 release)

**Goal:** All modules resolve connection + phone + credentials through one API.

| Change | Detail |
|--------|--------|
| Resolve | `getWaCredentialsServerOnly(accountId, { connectionId?, phoneNumberId? })` defaults to default phone |
| Call sites | inbox, bot, inbound, campaign-send, automations, templates sync, admin probes |
| Errors | Structured Graph errors, rate limit, idempotency keys |
| Isolation | Never load another account’s credentials |

**Primary file:** `cloud-api.ts` (extend).

### Phase 6 — Template management

- Keep `syncWaTemplates`  
- Bridge campaign UI to `wa_message_templates`  
- Statuses: DRAFT / PENDING / APPROVED / REJECTED / PAUSED / DISABLED  
- Validate vars/media via `planWhatsAppTemplateSend` before any dispatch  
- Optional: template create/submit Graph APIs behind feature flag  

**Primary files:** `templates.ts`, campaigns UI/API, inbox queries.

### Phase 7 — Campaign engine (template dispatch)

**Mandatory fix:**

```
processWhatsAppCampaignQueue
  → load approved wa_message_templates (or mapped Meta name)
  → planWhatsAppTemplateSend
  → sendWhatsAppTemplate
  → never fall back to sendWhatsAppText for template campaigns
```

Preserve: consent, opt-out, DND/quiet hours, wallet reserve/release, staging allowlist, rate limits, idempotency.

Align automations with journey `send_whatsapp_template` where business-initiated.

**Primary files:** `campaign-send.ts`, `api/campaigns/route.ts`, automations engine.

### Phase 8 — Inbox & Bot Builder

- Inbox: optional phone-line filter once multi-phone exists; keep care window  
- Bot: portal UI for `wa_bot_configs`; no duplicate bot engine  
- Ensure bot replies use gateway default/correct connection  

### Phase 9 — Webhook & security hardening

- Keep `/api/webhooks/whatsapp`  
- Prefer platform app secret; reduce full-tenant secret scan where possible  
- Persist webhook events + processing status + DLQ  
- Idempotency already partial via `provider_message_id` — extend  
- Enforce `whatsapp_inbox` on inbox API  
- Fail closed in production  

### Phase 10 — Billing & provider pricing

- Keep wallet architecture  
- Fix category accuracy once campaigns send real templates  
- Decide inbox debit policy explicitly (document + flag)  
- No double-charge on duplicate webhooks  

### Phase 11 — Navigation & UX completion

- Admin: Communications overview, Meta config, webhooks, tenant connections, pricing, certification  
- Portal: Settings → Integrations → WhatsApp, templates, campaigns, inbox, bot, usage  
- Reuse components; no unrelated redesign  

### Phase 12 — Testing & non-regression

Suites to extend:

- `npm run test:whatsapp`  
- `npm run test:communications`  
- New: ES state/security, multi-tenant isolation, campaign template dispatch, webhook signature  

Fix known baseline failures (cert evidence production env; wallet test isolation) **without** weakening assertions.

Run: `tsc`, lint, production build.

### Phase 13 — Meta staging & live certification

Evidence classes (separate):

1. CODE_IMPLEMENTED  
2. AUTOMATED_TESTED  
3. META_SANDBOX_VERIFIED  
4. STAGING_VERIFIED  
5. META_APP_REVIEW_APPROVED  
6. TECH_PROVIDER_ACCESS_VERIFIED  
7. PRODUCTION_VERIFIED  

Use real Meta assets; never fabricate. Keep self-service onboarding disabled until required approvals exist.

### Phase 14 — Production rollout

1. Additive migrations  
2. Verify manual tenants  
3. Feature-flag new ES / multi-connection  
4. Enable Super Admin config  
5. Internal ES test  
6. One controlled tenant  
7. Two-tenant isolation proof  
8. Meta production approvals  
9. Gradual self-service enablement  
10. Monitor webhooks, Graph limits, wallet, delivery  

**Rollback:** flag off; dual-read legacy columns; no destructive drops.  
**Deploy:** only with explicit user authorization.

---

## 3. Suggested implementation order (dependency)

```
Phase 0 docs
  → Phase 1 admin Meta UI (can start with env read-only)
  → Phase 2 tenant UI shell (sessionInfo client)
  → Phase 3 ES backend (unblocks real self-service)
  → Phase 4 schema (unblocks multi-number)
  → Phase 5 gateway cutover
  → Phase 6–7 templates + campaigns (campaigns can start after Phase 3 even on 1:1 schema)
  → Phase 8 inbox/bot polish
  → Phase 9 security ledger
  → Phase 10 billing alignment
  → Phase 11 nav polish
  → Phase 12–13 tests + Meta evidence
  → Phase 14 authorized rollout
```

**Parallelism note:** Phase 7 campaign template fix is high value and can proceed on the current 1:1 schema after Phase 0 review — still after or with Phase 6 template bridging. Prefer not to parallelize Phase 3 + Phase 4.

---

## 4. File touch map (expected)

| Phase | Key paths |
|-------|-----------|
| 1 | `src/app/(admin)/admin/communications/**`, `src/app/api/admin/whatsapp/**`, `staging-readiness.ts` |
| 2 | `portal/whatsapp/**`, `portal/settings/**`, nav |
| 3 | `embedded-signup.ts`, `embedded-signup/*/route.ts`, `cloud-api.ts` (subscribe/register wiring) |
| 4 | `migrations/03x_*.sql`, optional Prisma mirror |
| 5 | `cloud-api.ts`, all send/sync call sites |
| 6–7 | `templates.ts`, `campaign-send.ts`, campaigns UI/API, automations |
| 8 | inbox pages, new bot portal page, `bot.ts` |
| 9 | `webhooks/whatsapp/route.ts`, new event persistence |
| 10 | `wallet.ts`, pricing, campaign-send billing category |
| 11 | admin + portal layouts/nav |
| 12–13 | `__tests__/**`, `docs/whatsapp/*EVIDENCE*` |
| 14 | feature flags, runbooks |

---

## 5. Acceptance criteria (development-complete)

- Central Meta integration configurable in Super Admin  
- Tenant Connect with Meta discovers WABA/phones without manual IDs  
- Tokens encrypted; no secret leakage  
- Multi-tenant isolation verified by tests  
- Manual tenants still work  
- Campaigns send approved Meta templates when required  
- Inbox/bot use correct tenant connection  
- Webhooks signature-validated fail-closed in prod  
- Automated regression + production build pass  
- Real Meta staging evidence recorded separately from code-complete  

Meta production approval ≠ development-complete (report separately).

---

## 6. Blockers that pause production capability (not coding)

- Meta Business Verification  
- Tech Provider / Access Verification  
- App Review for Embedded Signup permissions  
- Permanent system-user token strategy  
- Explicit deploy authorization  

When blocked: continue independent code behind flags; document in tracker; do not fabricate success.
