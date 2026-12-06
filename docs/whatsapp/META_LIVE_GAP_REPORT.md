# WhatsApp Meta Live — Architecture & Gap Report

**Date:** 2026-12-06  
**Branch:** `main`  
**Scope:** Close gaps between Inbox code and real Meta Cloud API traffic (no UI redesign).

## Audit verdict

| Area | Status |
|------|--------|
| Inbox UI/APIs, care window gate, opt-out, attachments | Done |
| Live text/media Graph send (`mode=live` + connected) | Exists |
| Webhook inbound + status + GET verify | Exists |
| Meta `type: "template"` send | **Was missing** — addressed in Meta Live implementation |
| Graph template sync → `wa_message_templates` | **Was missing** — addressed |
| Outside-24h free-form on the wire | **Was broken** — hard-gated to template send only |
| Embedded Signup | API existed; portal UI + post-connect test/sync added |
| Webhook POST signature | Platform `WHATSAPP_APP_SECRET` (per-tenant secret fallback for multi-app dev) |
| Staging live send/receive proof | **BLOCKED** until test WABA credentials + evidence |

## Target architecture

```
Platform Meta App
  WHATSAPP_APP_SECRET          → POST X-Hub-Signature-256
  WHATSAPP_WEBHOOK_VERIFY_TOKEN → GET hub.verify_token
  Callback URL                 → /api/webhooks/whatsapp

Per-dealer (tenant)
  access_token (encrypted)     → Graph send / template sync
  phone_number_id              → outbound + webhook routing
  waba_id                      → template sync + fallback routing
```

Tenant resolution order on webhook POST:

1. `value.metadata.phone_number_id` → `account_wa` / `wa_credentials`
2. `entry.id` (WABA) → `waba_id` on credentials / account_wa

## Gaps closed by this workstream

1. `sendWhatsAppTemplate` with Graph `type: "template"` + components
2. Outside care window: never silently send free-form text in live mode
3. Graph `GET /{waba_id}/message_templates` sync into `wa_message_templates`
4. Monotonic delivery status on inbox messages; inbound idempotency on unique violation
5. Embedded Signup button + connection test + template sync after complete
6. Fixture tests (no live customer sends in CI)

## Remaining production blockers

- Meta App Review / Embedded Signup `config_id` may be missing until Meta approves
- Staging **PASS** requires real test-number send/receive evidence (see `META_LIVE_STAGING_VERIFICATION.md`)
- Inbound media download from Graph not in this slice
- Campaign/automation outbound still may use text helpers; Inbox path is template-correct first
