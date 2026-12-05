# Lead automation engine

## Architecture

Phase 6 extends existing `automation_rules` + `automation_execution_logs` with a **database-backed job queue** (`automation_jobs`). No Redis/BullMQ dependency — compatible with PGlite demo and Postgres production.

Flow:

1. Event fires (`fireAutomationTrigger`)
2. Enabled rules matching the trigger are selected
3. One job per rule is inserted with a stable **`event:` dedupe key** (unique per `account_id` + key for all statuses — migration 023)
4. `processAutomationJobs` claims queued rows and executes actions
5. Failures retry with exponential backoff up to `max_attempts`

## Triggers

| Trigger key | Typical use |
|---|---|
| `lead_created` | Welcome / qualify |
| `lead_assigned` | Notify agent |
| `agent_no_response` | Escalate |
| `follow_up_overdue` | Create follow-up activity |
| `site_visit_scheduled` / `site_visit_completed` | Visit confirmations & post-visit |
| `quotation_generated` / `quotation_not_accepted` | Quotation nudges |
| `property_status_changed` | Inventory alerts |
| `lead_converted` | Conversion workflows |
| Plus existing template triggers (`enquiry_no_reply`, `visit_reminder`, …) | Standard packs |

## Actions

- Send WhatsApp (template body / welcome copy) — consent gated
- Create follow-up activity
- Notify agent (execution log / internal channel)
- Visit confirmation & reminders (authorized only)

## Consent & eligibility

Customer WhatsApp messages require `whatsapp_consent === true` or legacy `consent === true` when `whatsapp_consent` is null. Opted-out / lost leads are skipped. Portal ingest sets consent from payload flags (demo samples remain eligible for **simulated** welcome only).

## UI

`/portal/automations` lists rules, job queue (process / retry), and explained execution history with error details.

## API

- `GET/POST /api/automations` — existing rule CRUD / toggle
- `GET/POST /api/automations/jobs` — list, process, retry, fire trigger
