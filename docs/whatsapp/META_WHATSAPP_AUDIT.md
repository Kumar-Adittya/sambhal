# Meta WhatsApp Integration Audit (Phase 1)

**Date:** 2026-12-17
**Audited commit:** `main` @ `613ee05` ("Clear create-tenant form fields after a successful create")
**Scope:** read-only audit. No application code, migration or Meta Dashboard change was made.
**Evidence level:** code inspection + local automated tests (PGlite, mock provider). **No real Meta API traffic was observed.** Nothing in this report proves the integration works live.

Earlier audit/tracker docs exist in this folder (`MASTER_ARCHITECTURE_AUDIT.md`, `MASTER_IMPLEMENTATION_TRACKER.md`, `META_LIVE_*`, dated 2026-12-06). They mark Phases 0 to 14 "complete", but every one of them says live Meta evidence is **absent**. This audit re-checks the code rather than trusting those statuses.

---

## 1. Brief vs. actual stack (mismatches)

| Brief says | Repository actually has | Impact |
|---|---|---|
| Backend Node.js / Express | **Next.js 16 App Router** route handlers (`src/app/api/**`), Node runtime | All work goes into Next.js routes and `src/lib/**`. No Express server exists. |
| Frontend React 18 / Vite | **Next.js 16 / React** server + client components, Tailwind, shadcn/ui | No Vite. |
| PostgreSQL or MySQL | **PostgreSQL** only. Canonical schema = `migrations/*.sql` applied by `scripts/migrate.mjs` during `npm run build`. Prisma exists but lags SQL (known drift). Local dev/tests use PGlite. | Schema changes = new numbered SQL migration. |
| Redis + workers | **No Redis.** Queue = Postgres tables (`campaign_audience`, `campaign_messages`) + a Postgres **worker lease** (`src/lib/jobs/worker-lease.ts`) + an in-process loop started from `src/instrumentation.ts` (`ENABLE_COMM_DISPATCH_LOOP=1`). Rate limits are in-memory per instance. | No separate worker service; sends run inside the web process. |
| Hosting AWS | **Railway** (project "endearing-creation", deploys `main` on push) at `https://sambhaalhub.com`. `vercel.json` crons are dead (Vercel retired). Object storage = Railway S3-compatible bucket. | "AWS env vars / Secrets Manager" → Railway variables. No managed secret manager. |
| Tenant "sambhaalhub" | No tenant with that slug exists in seeds; the live tenant list is only in the production DB, which the cloud container cannot reach. | Need Naman to name the account (slug/email) to connect. |

---

## 2. Component status

Legend: ✅ implemented (code) · 🟡 partial · ❌ missing · 🧪 mock/demo only. "Implemented" never means "live verified".

| # | Area | Status | What exists | Gaps found |
|---|---|---|---|---|
| 1 | Main branch | ✅ | Large WA surface: `src/lib/whatsapp/*` (~9k lines), migrations 021–036 | 1 failing test on main (see §5) |
| 2 | WA architecture | ✅ | Platform Meta config (`platform-meta.ts`, env or DB, env-first in prod), per-tenant encrypted creds (`account_wa`, `wa_credentials`), multi-connection tables (`wa_connections`, `wa_phone_numbers`, migration 032–034), central gateway (`gateway.ts`) | Two parallel credential stores (legacy 1:1 + multi-connection, dual-written) add risk |
| 3 | Meta Developer integration | 🟡 | Super Admin console `/admin/communications/meta` stores App ID, App Secret, WA App Secret, verify token, ES config id, Graph version | **No Meta app values are known to be configured** on Railway; DB `graph_api_version` is stored but ignored by send code (env only) |
| 4 | OAuth / Embedded Signup | 🟡 | `POST /api/whatsapp/embedded-signup/start` (DB state, 15 min, per-account, rate-limited, feature-gated), `/complete` (state consumed once, code exchange server-side, `debug_token`, Graph asset verification, token never returned) | Uses **ES v3** (`sessionInfoVersion: "3"`); v2/v3 deprecated 2026-10-15 → must move to **v4** config. After exchange it does **not** call `POST /{waba}/subscribed_apps` or `POST /{phone}/register` (Meta's required Tech Provider steps). If `sessionInfo` lacks IDs, flow dead-ends to manual entry. |
| 5 | Tenant↔WABA mapping | 🟡 | Graph-verified WABA/phone saved to tenant; unique index on live-routable `phone_number_id` across tenants | **No uniqueness on `waba_id`** across tenants and legacy `account_wa.phone_number_id` is not unique → same WABA can be attached to two tenants (inbound routing ambiguity) |
| 6 | Connection management | 🟡 | Lifecycle states (`onboarding-state.ts`), admin suspend / soft+hard disconnect, reauth flag, audit table | States don't match the required set (no Phone Number Pending, Verification Required, Webhook Failed, Token Expired, Restricted, Ready for Campaign). "Add another connection" button hard-disabled. |
| 7 | Phone number registration | 🟡 | `registerWhatsAppCloudNumber()` exists | Only called from the live-cert helper, not onboarding. **PIN defaults to `123456`** if `WHATSAPP_CLOUD_REGISTER_PIN` unset (this PIN becomes the number's 2-step PIN). |
| 8 | Access token mgmt | 🟡 | AES-256-GCM encryption, `token_expires_at`, reauth flag, `debug_token` at signup | **Encryption key falls back to a hard-coded string** (`sambhal-demo-portal-credentials-key`) when `PORTAL_CREDENTIALS_KEY` / `N8N_WEBHOOK_SECRET` are unset — and the repo is public. Only flagged as a "blocker" in portal env validation, not enforced at boot. No proactive expiry check/job. |
| 9 | Webhooks | 🟡 | `GET` verify (platform token, then per-tenant compat loop); `POST` HMAC-SHA256 with timing-safe compare, fail-closed when `NODE_ENV=production`; event ledger with unique provider id (dedupe), DLQ/retry columns; inbound → conversation/lead; statuses monotonic | See §3 S1 (cross-tenant signature fallback). Processing is **synchronous inside the request** (no async queue; slow DB → Meta retries). `field` is ignored: **no handling of `message_template_status_update`, `template_category_update`, `account_update`, `phone_number_quality_update`**. Inbound media not downloaded. |
| 10 | Template sync | ✅/🟡 | `GET /{waba}/message_templates` with paging → `wa_message_templates` (status incl. paused/disabled, category, components) ; manual "Sync templates" | No webhook-driven status refresh; no scheduled re-sync → a template paused/rejected by Meta stays "approved" locally until someone clicks Sync. No template **creation** from Sambhaal. |
| 11 | Campaign create/execute | 🟡 | Campaign module + modal, approved-template-only send via `sendWhatsAppTemplate`, variables from components, consent / opt-out / quiet hours / rate (20/min) / staging caps, idempotency key per audience row | Status set differs from brief (DB has draft/scheduled/sending/sent/cancelled/failed/paused; no Pending Approval, Queued, Processing, Partially Completed). Duplicate-send window: a `reserved` message row is re-sent if a second runner ("Run now" + loop) picks it up concurrently — no row lock / `SKIP LOCKED`. |
| 12 | Queue / workers | 🟡 | Postgres lease (90s TTL) + 60s in-process loop; stale `calling` → `reconcile` | Single process; no Redis (fine at current scale). Loop only runs if `ENABLE_COMM_DISPATCH_LOOP=1` on Railway (unverified). No alerting on stuck `reconcile` rows. |
| 13 | Delivery status | ✅/🟡 | sent/delivered/read/failed → inbox + `campaign_messages`, monotonic | Campaign-level analytics roll-ups exist; `pricing` object in status webhooks is not stored |
| 14 | Billing & pricing | 🟡 | `provider_pricing` with effective dates + status + tenant overrides, wallet reserve/release/settle with idempotency keys, ledger, billing reports | **Seed prices (marketing 80p + 20p markup, utility 40p, auth 35p) were activated by migration 036 without verification against Meta's INR rate card.** Wallet is **settled on API accept**, but Meta charges **on delivery** (per-message pricing since 2025-07-01). Refund idempotency key on `failed` webhook includes the event timestamp → two `failed` events can **refund twice**. Utility-in-service-window (free) not modelled. |
| 15 | Inbox / inbound | ✅ | Webhook → conversations/messages, bot gating, agent handover, opt-out keyword, care-window gate on replies | Opt-out keywords are hard-coded English (`stop|unsubscribe|opt-out`), not configurable; STOP writes `wa_opt_outs` but doesn't flip `leads.whatsapp_consent` or log `consent_records` |
| — | Contacts / consent | 🟡 | Leads CSV import, dedupe/merge, `consent_records` ledger table, `communication_preferences`, suppression list, `wa_opt_outs` | Campaign gate reads **booleans**, not the consent ledger → no source/timestamp/category proof per send. No Excel import for audiences. |
| — | Demo/mock | 🧪 | `COMMUNICATIONS_PROVIDER_MODE=mock`, `demo_simulated` statuses, demo template auto-approval (`demo-templates.ts`) | Demo seeding marks templates "approved" and sets `whatsapp_consent=true` on **all leads** of `is_demo` accounts. Guarded by `isDemoBootstrapAllowed()` + `is_demo`, but must never touch the real tenant. Production boot rejects `mock`. |

---

## 3. Security findings

| ID | Severity | Finding | Location |
|---|---|---|---|
| S1 | **High** | Webhook signature check accepts a payload if it validates against **any** tenant's stored `app_secret` (final loop over all tenants). A tenant who saved their own app secret (Advanced/manual mode) can sign a forged payload claiming another tenant's `phone_number_id` and inject inbound messages / status changes into that tenant. In the single-platform-app model, only the platform `WHATSAPP_APP_SECRET` should be accepted. | `cloud-api.ts` `verifyWhatsAppWebhookSignatureMultiTenant` |
| S2 | **High** | Credential encryption key falls back to a hard-coded constant in a public repo. If Railway lacks `PORTAL_CREDENTIALS_KEY`, every stored Meta token is effectively plaintext to anyone with a DB copy. Must fail closed at boot. | `integrations/portals/crypto.ts`, also `auth.ts`, `razorpay.ts`, `object-store.ts` |
| S3 | Medium | Default 2-step PIN `123456` used when registering numbers. | `cloud-api.ts` `registerWhatsAppCloudNumber` |
| S4 | Medium | Same WABA can be bound to multiple tenants (no unique constraint on `waba_id`; legacy phone id not unique). | migrations 025/032 |
| S5 | Medium | Double wallet refund possible on repeated `failed` status webhooks. | `communications/events.ts` |
| S6 | Medium | Concurrent campaign runners can double-send a `reserved` row. | `whatsapp/campaign-send.ts` |
| S7 | Low | GET verify loops over all tenants decrypting verify tokens (O(n) decrypts per unauthenticated request) — DoS amplification. | webhook route GET |
| S8 | Low | Rate limits are in-memory per instance. | `security/rate-limit.ts` |

Good practices confirmed: OAuth `state` is random, DB-stored, single-use, tenant-bound, 15-min expiry; code exchange is server-side; tokens never returned to the browser; Graph verification rejects spoofed WABA/phone IDs; CSRF middleware on mutating dealer APIs; webhook raw-body HMAC with timing-safe compare; production boot refuses mock provider mode.

---

## 4. Platform deadlines (from current Meta docs)

| Item | Deadline | Repo state |
|---|---|---|
| Graph API **v21.0 expires 2027-01-21** | ~5 weeks | Default everywhere is `v21.0` (env `WHATSAPP_GRAPH_VERSION` overrides). Must move to v24+ (current: v26.0). |
| Embedded Signup v2/v3 deprecated **2026-10-15** | passed | Code launches `sessionInfoVersion: "3"`; needs a v4 Facebook Login for Business configuration. |
| India WABAs must bill in **INR by 2026-12-31**, else delivery stops 2027-01-01 | 2 weeks | Not a code item: Naman must confirm the Sambhaal WABA payment currency in WhatsApp Manager. |
| Per-message pricing, charged **on delivery** (since 2025-07-01) | in force | Wallet settles on accept (see §2 #14). |
| Onboarding limit 10 new customers / 7 days until Business Verification + App Review + Access Verification (then 200) | — | Unknown status of Sambhaal's portfolio. |

---

## 5. Baseline checks run (2026-12-17, local container)

| Command | Result |
|---|---|
| `npx tsc --noEmit` | PASS |
| `npm run test:whatsapp` | **96 / 97 pass, 1 fail** — `gateway phases 5-9 › campaign queue uses approved Meta template…`: queue returns `blocked: 1` (wallet reservation refused; test fixture has no wallet balance since priced WhatsApp became active). Test drift, not a confirmed product bug, but it means the campaign path has no passing end-to-end test on main. |
| `npm run test:communications` (mock provider) | PASS 47 / 47 |
| Live endpoint check (`sambhaalhub.com/api/webhooks/whatsapp`) | **Not possible from the cloud container** (host not in network allowlist). To be checked from Naman's browser. |

Mock-provider test passes are not evidence of a working Meta integration.

---

## 6. Why "Connect with Meta" is disabled

The portal page (`/portal/whatsapp`) renders a disabled **"Connect with Meta (platform not configured)"** button when `embeddedSignupConfigured()` is false. That function requires **all three** of:

1. Meta App ID (`META_APP_ID` env or Super Admin console),
2. Meta App Secret (`META_APP_SECRET` env or console),
3. Embedded Signup configuration ID (`WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` env or console).

In production, env values win over the console (`env_first`). So the root cause is **missing platform Meta app configuration**, not a UI bug. The page additionally hides everything unless the tenant has the `whatsapp_inbox` feature. Enabling the button without fixing the gaps in §2 #4 (v4 config, WABA subscribe, phone register) would produce "connected" tenants that never receive webhooks.

---

## 7. "Connected" is reported too early

`testWaConnection()` marks a tenant `connected` after one successful `GET /{phone_number_id}`. It does not check: app subscribed to WABA, phone registered, display name status, messaging limit / quality, account restrictions, payment method, or webhook delivery. This violates the requirement "never display Connected when required API checks fail".

---

## 8. Production blockers (summary)

1. No Meta Developer App values configured / verified (App ID, secrets, verify token, ES v4 config id).
2. Meta permissions `whatsapp_business_management` + `whatsapp_business_messaging` need **Advanced Access** (App Review) and Tech Provider status before onboarding any business other than Sambhaal's own portfolio.
3. Embedded Signup flow incomplete (v4, subscribe, register).
4. S1 and S2 security fixes.
5. Graph v21 sunset (2027-01-21).
6. Billing correctness: verified INR rate card, settle on delivery, refund idempotency.
7. No real Meta evidence (outbound, inbound, statuses) recorded anywhere.
8. INR billing currency on the WABA before 2026-12-31 (manual, Meta side).
