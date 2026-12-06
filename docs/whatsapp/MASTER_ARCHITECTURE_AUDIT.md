# Sambhaal WhatsApp Master Architecture Audit

**Phase:** 0 (read-only)  
**Date:** 2026-12-06  
**Branch:** `main`  
**Code baseline audited:** `3159b59` — *Fix inbox Meta template #132012 by planning components before send.*  
**Phase 0 docs commit:** `2910ab6` (three MASTER docs).  
**Tracker SHA note commit:** `96c91a0` (documentation-only follow-up; not a second audit).  
**Scope:** Multi-tenant WhatsApp Business platform readiness vs target Tech Provider / Embedded Signup self-service architecture.  
**Constraint:** Phase 0 itself modified no application code (docs only).

---

## 1. Executive verdict

Sambhaal already has a **working Cloud API stack** for a single WhatsApp connection per tenant: encrypted credentials, central webhook, inbox (including approved-template send + `#132012` planning), template Graph sync, campaign wallet controls, bot/inbound/handover, and a Super Admin health/certification surface.

It is **not yet** a complete self-service Tech Provider platform:

| Capability | Status |
|------------|--------|
| Manual per-tenant Cloud API credentials | Implemented |
| Embedded Signup shell (start/complete + FB.login) | Partial scaffold |
| Automatic WABA / phone discovery from Meta session | Missing |
| Multi-WABA / multi-phone per tenant | Schema + gateway implemented (Phase 4–5); ops UX still thin |
| Super Admin central Meta platform console | Implemented (Phase 1) |
| Campaign outbound as Meta templates | Implemented (Phase 7) — requires mapped approved `wa_message_templates` |
| Tenant isolation on webhook routing | Gateway + legacy fallback; ledger dedup (Phase 9) |
| Meta App Review / Tech Provider approval | External — not code |

**Principle for all later phases:** extend and improve existing modules; do not rebuild Inbox, Bot, Campaigns, Wallet, or Cloud API from scratch.

---

## 2. Application stack (verified)

- Next.js App Router + TypeScript
- PostgreSQL via raw SQL (`src/lib/db.ts`) and dual migration paths
- Prisma present but **incomplete** for WhatsApp tables (see §5)
- Tenant isolation via `account_id` on nearly all WA rows
- Portal (dealer) + Super Admin route groups
- Production host historically Railway (`sambhaalhub.com`); communications env fail-closed helpers in `src/lib/communications/env.ts` + `src/instrumentation.ts`

---

## 3. Existing WhatsApp implementation map

### 3.1 Core libraries (`src/lib/whatsapp/`)

| File | Role |
|------|------|
| `cloud-api.ts` | Credential load/save (encrypted), connection test, text/template/media send, webhook HMAC multi-tenant, WABA `subscribed_apps`, phone `register`, opt-out |
| `embedded-signup.ts` | OAuth state create/consume, code→token exchange, requires client-supplied WABA/phone |
| `templates.ts` | Graph template sync, `planWhatsAppTemplateSend`, body variable helpers |
| `inbound.ts` | Inbound conversation upsert, bot trigger, status helpers |
| `bot.ts` | Auto-reply (OpenAI or heuristic) via text send |
| `handover.ts` | Human takeover / control mode |
| `campaign-send.ts` | WA campaign queue: consent, opt-out, quiet hours, wallet, **approved Meta template send** |
| `gateway.ts` | Multi-connection resolve for outbound + inbound (Phase 5) |
| `webhook-events.ts` | Webhook ledger dedup / retry / dead-letter (Phase 9) |
| `staging-readiness.ts` | Configuration Ready / Connection Verified / Live Certified separation |
| `certification-evidence.ts` | Evidence ledger; refuses fabricated live claims |
| `meta-connectivity.ts` | Graph probes |
| `sanitize-diagnostics.ts` | Redacts secrets from admin diagnostics |
| `agent-routing.ts`, `analytics.ts`, `visits.ts` | Supporting CRM/WA features |

### 3.2 APIs

| Route | Purpose |
|-------|---------|
| `POST/GET /api/whatsapp/config` | Manual save, test, subscribe webhooks, live cert send, purge synthetic |
| `POST /api/whatsapp/embedded-signup/start` | Issue OAuth state + return app/config ids |
| `POST /api/whatsapp/embedded-signup/complete` | Consume state, exchange code, save config, test, sync templates |
| `POST /api/whatsapp/templates/sync` | Sync Meta templates |
| `GET/PATCH /api/whatsapp/bot` | Bot config API (no portal UI) |
| `GET/POST /api/webhooks/whatsapp` | Central Meta webhook |
| `GET/POST /api/inbox` | Inbox send/list (template-aware) |
| `/api/admin/whatsapp/{health,probe,evidence}` | Super Admin ops |

### 3.3 UI

| Surface | Path | Notes |
|---------|------|-------|
| Tenant WA setup | `/portal/whatsapp` | Manual + Connect with Meta |
| Tenant inbox | `/portal/inbox` | Two-way messaging |
| Tenant campaigns | `/portal/campaigns` | Local template studio + WA channel |
| Tenant settings | `/portal/settings` | Link to WhatsApp; no `/settings/integrations/whatsapp` |
| Super Admin WA | `/admin/whatsapp` | Health / cert states |
| Super Admin wallet | `/admin/communications-wallet` | Credits/pricing adjacent |
| Target Super Admin Meta console | `/admin/communications/meta` | **Does not exist** |

### 3.4 Related (do not confuse)

- Meta **Ads** OAuth: `src/lib/ads/oauth.ts` — richer state handling / asset discovery; pattern to reuse for WA ES, not the same product surface.
- `campaign_message_templates` — local campaign studio copy; not the Meta Graph catalog.

---

## 4. Target vs current architecture

```
CURRENT (1:1)
  accounts ──UNIQUE──► account_wa (waba_id, phone_number_id)
           ──PK──────► wa_credentials (token, secrets, IDs)

TARGET (1:N)
  accounts ──► wa_connections (WABA / portfolio / method / status)
                    └──► wa_phone_numbers (phone_number_id, default, health)
                    └──► credentials (per connection)
```

Shared platform today (correct direction):

- One Meta Developer App (`META_APP_ID` / secrets)
- One central webhook `/api/webhooks/whatsapp`
- Per-tenant encrypted access tokens
- Tenant resolution by Meta `phone_number_id` then `waba_id`

---

## 5. Database audit

### 5.1 Dual migration paths

| Path | Location | Role |
|------|----------|------|
| **Canonical for full WA schema** | `migrations/*.sql` via `scripts/migrate.mjs` | Creates `wa_credentials`, conversations, bots, OAuth states, etc. |
| Prisma | `prisma/migrations/` + `schema.prisma` | Models mainly `AccountWa`; several WA tables are ALTER-only or missing CREATE |

**Risk:** Prisma-only empty DB will not match production WA surface. Prefer legacy SQL as source of truth until models are fully backfilled.

### 5.2 Confirmed limitations

| Constraint | Location | Impact |
|------------|----------|--------|
| `account_wa.account_id` UNIQUE | `001_foundation.sql` | One WA row per tenant |
| `wa_credentials.account_id` PK | `001_foundation.sql` | One credential bundle per tenant |
| `account_wa_live_phone_number_id_uidx` | `025_wa_templates_meta_sync.sql` | One live tenant per Meta phone id (good isolation; blocks multi-number) |
| Conversations unique `(account_id, wa_id)` | foundation | No sending-line dimension |
| `whatsapp_oauth_states` | `022_…` | State only; not full onboarding session machine |

### 5.3 Key WA-related tables (legacy chain)

- `account_wa`, `wa_credentials`
- `conversations`, `conversation_messages`, `conversation_audit_events`, `inbox_attachments`
- `wa_message_templates`, `wa_opt_outs`
- `wa_bot_configs`, `wa_bot_logs`
- `whatsapp_oauth_states`
- `wa_certification_evidence`
- Campaign/wallet: `marketing_campaigns`, `campaign_audience`, `campaign_messages`, `campaign_message_templates`, `communication_wallets`, `wallet_transactions`, `communication_usage`, `tenant_channels`, `communication_providers`

### 5.4 Missing logical entities (Phase 4)

- WhatsApp connections (multi)
- Phone numbers (multi per connection)
- Credentials keyed by connection
- Rich onboarding sessions
- Connection audit events
- Durable webhook event ledger

---

## 6. Embedded Signup & OAuth audit

### Implemented

- Env gate: `META_APP_ID`, `META_APP_SECRET`, `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID`
- Server OAuth state: 15m expiry, single-use DELETE, bound to `account_id`
- Code exchange with app secret (server-only)
- Encrypted token persist via `saveWaCloudConfig`
- Post-complete `testWaConnection` + conditional `syncWaTemplates`
- Portal **Connect with Meta** button when configured

### Missing / unsafe relative to Tech Provider goal

1. No Meta `sessionInfo` / `postMessage` capture of WABA + phone from Embedded Signup UI  
2. **Frontend-supplied `waba_id` / `phone_number_id` are trusted** (`exchangeEmbeddedSignupCode`)  
3. No Graph asset ownership verification (`debug_token`, client WABA listing)  
4. `subscribeWabaWebhookApps` / `registerWhatsAppCloudNumber` exist but are **not** called from ES complete  
5. No onboarding state machine (Connecting → Assets → Subscribe → Register → Connected)  
6. No feature entitlement / rate limit on ES routes (unlike Ads OAuth / config feature gate)  
7. No ES-specific automated tests  
8. Token `expires_in` not persisted from ES exchange  

**Practical outcome:** ES is a code-exchange shortcut that still needs manual IDs and manual/ops webhook subscribe — not tenant self-service.

---

## 7. Gateway, webhook, security

### Strengths

- Per-`accountId` credential resolution for all sends  
- Production-like signature requirement (`NODE_ENV` / `VERCEL_ENV` / `COMMUNICATIONS_PROVIDER_MODE=live` / `WHATSAPP_REQUIRE_SIGNATURE=1`)  
- Platform verify token + per-tenant encrypted verify tokens  
- Unmapped webhook events logged and skipped (no cross-tenant write)  
- Secrets never returned from admin health APIs (`sanitize-diagnostics`)  
- Inbox refuses carousel/media-header templates (`planWhatsAppTemplateSend`) to avoid Meta `#132012`

### Gaps / vulnerabilities

| Issue | Severity | Notes |
|-------|----------|-------|
| HMAC fallthrough tries all tenant `app_secret`s | Medium | After platform secret; works for multi-tenant but expands attack surface / CPU |
| Inbox API missing `requireFeature("whatsapp_inbox")` | Medium | Setup routes enforce; inbox does not |
| Client-trusted asset IDs on ES | High | Must fix in Phase 3 |
| No durable webhook event table / DLQ | Medium | Ops visibility incomplete |
| Inbound media not downloaded from Graph | Low/Med | Placeholders only |
| Unsigned webhook POST allowed when signature not required | Expected in local; must stay fail-closed in prod |

---

## 8. Templates

- **Meta catalog:** `wa_message_templates` synced from Graph; used by inbox  
- **Campaign studio:** `campaign_message_templates` local; stored on campaign create  
- Status mapping: draft/pending/approved/rejected (+ demo); target statuses PAUSED/DISABLED not fully modeled  
- Inbox planning validates body vars / refuses unsupported structures  
- Sync does not prune Meta-deleted templates  
- No tenant UI to create/submit templates to Meta (sync-only)

---

## 9. Campaigns (critical gap)

[`src/lib/whatsapp/campaign-send.ts`](../../src/lib/whatsapp/campaign-send.ts):

- Prices category **`template`**
- Sends via **`sendWhatsAppText`** with free-form `message_body`
- Ignores Meta template name/language/components and marketing `template_id`

Also:

- `dispatchQueuedCampaign` marks WhatsApp as unsupported channel (separate SMS/email path)
- Automations often use text send; journey planner mentions `send_whatsapp_template` without engine parity

**Production impact:** Business-initiated / outside-24h campaign blasts will fail Meta policy or be incorrectly billed as templates while sending text.

Inbox path is the correct reference implementation (`getApprovedWaTemplate` + `planWhatsAppTemplateSend` + `sendWhatsAppTemplate`).

---

## 10. Inbox & Bot

### Inbox — largely ready

- Tenant-scoped conversations  
- Care window / template gate  
- Opt-out indicators  
- Handover / agent assignment  
- Delivery status updates from webhook  

### Bot — backend only

- `wa_bot_configs` + `/api/whatsapp/bot`  
- Inbound auto-reply uses tenant credentials  
- **No portal Bot Builder UI**  
- Entitlement `whatsapp_bot` on API; discoverability gap  

---

## 11. Billing & wallet

- Campaign path: reserve → send → settle/release with idempotency keys  
- Demo simulated sends are not billable  
- Admin credit/debit + immutable ledger intent  
- Inbox/agent outbound **not** wallet-debited (product decision for Phase 10)  
- Pricing/category mismatch when campaigns send text but price as template  

---

## 12. Environment variables & validation

| Variable | Role |
|----------|------|
| `META_APP_ID` / `META_APP_SECRET` | ES + Graph app |
| `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` | FB.login config_id |
| `WHATSAPP_APP_SECRET` | Platform webhook HMAC |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` / `WHATSAPP_VERIFY_TOKEN` | GET challenge |
| `WHATSAPP_REQUIRE_SIGNATURE` | Force signature |
| `WHATSAPP_GRAPH_VERSION` | Default `v21.0` |
| `WHATSAPP_CLOUD_REGISTER_PIN` | Phone register |
| `PORTAL_CREDENTIALS_KEY` | Token encryption |
| `COMMUNICATIONS_PROVIDER_MODE` | mock/live |
| `COMMUNICATIONS_ENABLED_CHANNELS` | Channel kill switch |
| `COMM_DISPATCH_SECRET` | Dispatch auth |
| `WHATSAPP_CERTIFICATION_ENVIRONMENT` | Evidence env |

Validation: `assertCommunicationsProductionReady`, `getWhatsAppPlatformEnvDiagnostics`, staging readiness report.  
Never mark Meta App Review / Tech Provider complete from local env alone.

---

## 13. Tests & CI

- **No** `.github/workflows` CI found in repo  
- Scripts: `test:whatsapp`, `test:communications`, plus billing/security/ads suites  

### Baseline results

**Phase 0 reproduction (code `3159b59`):**

| Check | Result | Detail |
|-------|--------|--------|
| `npx tsc --noEmit` | PASS | Clean |
| `npm run test:whatsapp` | FAIL 42/43 | Cert evidence: production `qualifies_as_live` vs staging isolation assertion drift after `9fca8ac` |
| `npm run test:communications` | FAIL 37/41 | Nestfind wallet pre-credited `50000` by voice demo seed |
| `npm run lint` | FAIL | 8 errors, 1 warning |
| `npm run build` | Deferred | Phase 0 |

**Post-stabilization:** see `MASTER_IMPLEMENTATION_TRACKER.md` §Baseline results (checks green; no WhatsApp feature phases started).

---

## 14. Duplicate / overlapping services

| Overlap | Notes |
|---------|-------|
| `wa_message_templates` vs `campaign_message_templates` | Bridge in Phase 6–7; do not delete either abruptly |
| Ads OAuth vs WA Embedded Signup | Share patterns; keep APIs separate |
| Platform vs tenant webhook secrets | Intentional; document ops preference for platform secret |
| Admin `/admin/whatsapp` vs future `/admin/communications/meta` | Extend/relocate carefully; avoid two sources of truth |

---

## 15. Meta compliance gaps

1. Tech Provider onboarding / Access Verification — external  
2. App Review permissions for Embedded Signup — external  
3. Business Verification — external  
4. Temporary user tokens vs permanent system-user tokens — ops  
5. Campaign template policy vs current text dispatch — **code gap**  
6. Certification evidence must remain evidence-backed (`wa_certification_evidence`)  

Existing docs (`META_LIVE_*`, `WHATSAPP_FUNCTIONAL_IMPLEMENTATION_REPORT.md`) remain useful; some older campaign audits still claim ES “not implemented” (stale — shell exists).

---

## 16. Production blockers (ordered)

1. Campaign/automation template dispatch gap  
2. Incomplete Embedded Signup (asset trust + subscribe/register automation)  
3. One-connection schema vs multi-number product goal  
4. Missing Super Admin Meta platform configuration UI  
5. Baseline test failures (cert evidence + wallet isolation)  
6. Lint debt  
7. Meta external approvals  
8. Prisma/legacy migration drift for greenfield deploys  

---

## 17. Migration plan (high level — implement Phase 4)

1. Additive tables: connections, phone numbers, credentials-by-connection, onboarding sessions, connection audits, webhook events  
2. Backfill one connection + one phone + one credential row per existing `account_wa` / `wa_credentials`  
3. Keep reading legacy columns until gateway dual-read works  
4. Unique `(phone_number_id)` for live lines across tenants  
5. Only later (separate approval): drop `account_id` uniqueness if fully superseded  
6. Mirror critical SQL into Prisma migrations if Prisma deploy path must stay viable  

---

## 18. Regression risks

| Change area | Risk |
|-------------|------|
| Credential schema | Overwriting/losing live tenant tokens |
| Webhook routing | Cross-tenant message delivery |
| Campaign template switch | Silent text fallback (forbidden) |
| ES complete rewrite | Breaking manual tenants still on paste-token |
| Feature flags | Locking out existing connected dealers |
| Wallet tests | False confidence if suite remains flaky |

---

## 19. API & UI gap summary

**API gaps:** Graph asset discovery; ES lifecycle; multi-connection CRUD; webhook event query; Meta template create/submit; campaign template send; admin Meta config CRUD (server-side secrets).

**UI gaps:** `/admin/communications/meta*`; `/portal/settings/integrations/whatsapp`; multi-number management; campaign Meta template picker; bot builder; clearer ES progress states; advanced-only manual credentials.

---

## 20. Security audit snapshot

| Control | Status |
|---------|--------|
| Tenant auth on portal WA APIs | Present (dealer session) |
| Encrypted tokens at rest | Present |
| Secrets in frontend responses | Blocked by design |
| OAuth state single-use / expiry | Present for WA ES |
| CSRF | Session + state; no dedicated CSRF header on ES |
| Webhook signature fail-closed (prod-like) | Present |
| Trust frontend asset IDs | **Fail — must fix** |
| Admin conversation access | Admin WA pages avoid conversation content today — keep that boundary |
| Token logging | Avoided in happy paths; keep redaction discipline |

---

## 21. Recommendation

Proceed to **Phase 1–2 (UI)** only after stakeholder review of this audit + [`MASTER_IMPLEMENTATION_PLAN.md`](./MASTER_IMPLEMENTATION_PLAN.md). Highest engineering leverage after UI scaffolding:

1. Phase 3 ES completion (stop trusting client asset IDs)  
2. Phase 7 campaign template dispatch (Meta policy)  
3. Phase 4 additive multi-connection schema  

Do **not** deploy automatically; Phase 14 requires explicit authorization.
