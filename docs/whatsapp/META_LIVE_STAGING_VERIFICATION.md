# Meta Live Staging Verification

**Status: BLOCKED** — no live Meta send/receive evidence recorded in this environment.

Certification attempt for commit `4148450`: see [`META_LIVE_STAGING_REPORT.md`](./META_LIVE_STAGING_REPORT.md) (decision **BLOCKED**).

Do **not** mark staging PASS until every checkbox below has real evidence (screenshots, Graph response ids, or webhook logs). Simulated / demo_simulated responses do **not** count.

## Prerequisites

- [ ] Staging HTTPS host with `/api/webhooks/whatsapp` publicly reachable
- [ ] Postgres migrated through `025_wa_templates_meta_sync.sql`
- [ ] Env set: `PORTAL_CREDENTIALS_KEY`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_REQUIRE_SIGNATURE=1`
- [ ] Test WABA + phone number (Meta test numbers preferred)
- [ ] Dealer account non-demo, `whatsapp_inbox` entitled, mode=live, connection test OK

## Procedure

1. Meta Developer Console → webhook URL `https://<host>/api/webhooks/whatsapp`, verify token = platform `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, fields `messages`.
2. Save dealer Cloud API credentials on `/portal/whatsapp` → Test connection → expect Connected.
3. Sync templates → expect approved templates listed in Inbox Templates modal.
4. From a Meta test handset, send an inbound message → appears in `/portal/inbox` with `provider_message_id`.
5. Reply inside 24h with free-form text → Graph accepts; status progresses sent → delivered (and read if opened).
6. Wait/simulate outside window → free-form reply rejected by app; approved template send uses Graph `type: template` and is accepted.
7. Capture: inbound wamid, outbound wamid, status webhook payload, template sync count.

## Evidence log

| Check | Result | Evidence |
|-------|--------|----------|
| Webhook verify GET | BLOCKED | |
| Signature POST | BLOCKED | |
| Inbound text | BLOCKED | |
| Outbound text (inside window) | BLOCKED | |
| Template send (outside window) | BLOCKED | |
| Status delivered/read | BLOCKED | |
| Multi-tenant phone_number_id isolation | BLOCKED | |

## Sign-off

- Operator:  
- Date:  
- Staging PASS: **NO** (blocked until evidence above)
