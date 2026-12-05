# Production blocker audit

Verified against the repository on 2026-12-05. Status reflects code as inspected, not prior documentation alone.

Legend: **OPEN** still blocks production; **PARTIAL** code path exists but unverified or unsafe; **OK** not a blocker for controlled launch.

---

## 1. SES live sending / SDK

| Field | Detail |
|---|---|
| Status | **OPEN** |
| Current | `sendEmailMessage` returns `ses_live_not_enabled` when `SES_FROM_EMAIL` is set. No `@aws-sdk/client-ses` dependency. Missing from-email → mock accept. |
| Root cause | SES intentionally stubbed; SDK never added. |
| Files | `src/lib/communications/providers.ts`, `package.json`, `.env.example` |
| DB | None required for send; bounce/complaint use `message_events` / `suppression_list` |
| Security | Live mode must not mock-accept when SES is “enabled” by env alone |
| Steps | Add SES SDK; SendEmail; map MessageId; SNS/SES webhook validation; health check |
| External | AWS account, verified identity, SNS topic for events |
| Verify | Admin test-send returns MessageId; bounce updates suppression |

## 2. MSG91 API + DLT

| Field | Detail |
|---|---|
| Status | **PARTIAL** |
| Current | Live `POST .../api/v5/flow/` when auth key + sender + `MSG91_TEMPLATE_ID` set. Missing template → hard fail. Missing key/sender → **silent mock**. |
| Root cause | Live HTTP exists; silent mock on missing creds; native DLR not parsed |
| Files | `providers.ts`, `api/webhooks/msg91/route.ts` |
| DB | None |
| Security | Mock must not bill; live without DLT must fail closed |
| Steps | Hard-fail missing creds in live; health check; native DLR mapping; reconcile |
| External | MSG91 account, DLT PE/template approval |
| Verify | Live accept + DLR webhook → delivered; no wallet debit on mock |

## 3. MSG91 webhook auth

| Field | Detail |
|---|---|
| Status | **PARTIAL** |
| Current | Custom `x-sambhal-webhook-secret` vs `MSG91_WEBHOOK_SECRET`. Body shape `{event_id,message_id,status}` — not MSG91 native DLR. |
| Root cause | Adapter webhook, not vendor payload |
| Files | `api/webhooks/msg91/route.ts`, `meta-signature.ts` |
| Steps | Keep shared-secret auth; add native DLR parser; document MSG91 callback config |
| External | MSG91 callback URL + secret configuration |
| Verify | Unauthorized → 401; duplicate event_id → no double process |

## 4. Meta WhatsApp Cloud API

| Field | Detail |
|---|---|
| Status | **PARTIAL** |
| Current | Graph send when dealer `account_wa.mode=live` + `connection_status=connected` + encrypted token. Else demo simulate. |
| Root cause | Manual credentials work; demo path bills wallet today |
| Files | `whatsapp/cloud-api.ts`, `whatsapp/campaign-send.ts` |
| Steps | Stop billing simulated; block launch without connected WABA |
| External | Per-dealer WABA + phone |
| Verify | Connected dealer live accept; unconnected → no Meta call, no debit |

## 5. WhatsApp Embedded Signup

| Field | Detail |
|---|---|
| Status | **OPEN** |
| Current | Not implemented. Ads OAuth exists separately (`ads/oauth.ts`). |
| Root cause | Feature never built |
| Files | New routes under `api/whatsapp/embedded-signup/*`; reuse `saveWaCloudConfig` |
| DB | Reuse `wa_credentials` / `account_wa`; optional oauth state table |
| External | Meta App, Tech Provider / Embedded Signup config_id, App Review |
| Verify | Dealer completes Connect → phone_number_id stored → status connected |

## 6. Dealer WABA credential management

| Field | Detail |
|---|---|
| Status | **PARTIAL** |
| Current | Manual `POST /api/whatsapp/config` encrypts tokens into `wa_credentials`. |
| Root cause | Manual only; no ES |
| Files | `api/whatsapp/config/route.ts`, `cloud-api.ts` |
| Security | Tokens server-only; never return plaintext to client |
| Steps | Keep manual as fallback; ES as primary |

## 7. WhatsApp webhook signature

| Field | Detail |
|---|---|
| Status | **OPEN** |
| Current | HMAC only if `WHATSAPP_APP_SECRET` set; else unsigned accepted unless `WHATSAPP_REQUIRE_SIGNATURE=1`. |
| Root cause | Fail-open default |
| Files | `api/webhooks/whatsapp/route.ts` |
| Steps | Production startup requires secret; reject unsigned always when `NODE_ENV=production` or `COMMUNICATIONS_PROVIDER_MODE=live` |
| Verify | Missing/invalid signature → 401 |

## 8. COMM_DISPATCH_SECRET

| Field | Detail |
|---|---|
| Status | **OK** (when set) |
| Current | Fail-closed via `webhookSecretMatches` on dispatch route |
| Files | `api/webhooks/communications-dispatch/route.ts` |
| Steps | Startup validation must require secret in production |

## 9. Production provider mode

| Field | Detail |
|---|---|
| Status | **OPEN** |
| Current | `COMMUNICATIONS_PROVIDER_MODE=mock` forces mock. No startup rejection of mock in production. |
| Steps | Fail startup when production + mock; live missing creds → hard fail not mock |

## 10. Provider pricing

| Field | Detail |
|---|---|
| Status | **OPEN** |
| Current | Seed rows always used as active. No verified/placeholder status. |
| Files | `pricing.ts`, migration 021 |
| Steps | Add `status` (`draft`/`verified`/`active`/`expired`); live launch requires `active` |

## 11. Wallet reservation / settlement

| Field | Detail |
|---|---|
| Status | **PARTIAL** |
| Current | Reserve = debit; release on reject. Simulated accepts still reserve permanently + `communication_usage`. No separate settle type. Reconcile does not release. |
| Root cause | Mock treated as billable accept |
| Files | `dispatch.ts`, `campaign-send.ts`, `wallet.ts` |
| Steps | Simulated → release + not_billable; live accept → settled; reconcile → pending_reconciliation |

## 12. Razorpay wallet top-up

| Field | Detail |
|---|---|
| Status | **OPEN** |
| Current | Razorpay works for SaaS subscriptions only. Admin wallet credit exists. |
| Files | `billing/razorpay.ts`, admin wallet API |
| Steps | Reuse order/verify/webhook → `adjustWallet` credit |

## 13. Provider webhooks

| Field | Detail |
|---|---|
| Status | **PARTIAL** |
| Current | Custom secrets for MSG91/SES; WA Meta HMAC optional; events idempotent via `message_events` |
| Steps | SNS signature for SES; native MSG91 DLR; mandatory WA HMAC in prod |

## 14. SQL / cron scheduling

| Field | Detail |
|---|---|
| Status | **OK** |
| Current | `communications-dispatch` reclaim + batch send; quiet hours; pause/resume |
| Note | BullMQ not required |

## 15. Automated tests

| Field | Detail |
|---|---|
| Status | **PARTIAL** |
| Current | Mock-mode suite; asserts SES stub; DLT required; currently **expects** mock SMS to debit wallet |
| Steps | Invert mock-billing assertion; add env validation + pricing status tests |

---

## Priority order for implementation

1. Billing safety (no mock debit) + delivery/billing states  
2. Production env validation + mandatory WA signatures  
3. Pricing `active`/`verified` gate  
4. SES live adapter  
5. MSG91 live hardening + DLR  
6. Razorpay wallet top-up  
7. Embedded Signup (code + BLOCKED live until Meta)  
8. QA harness + readiness report  
