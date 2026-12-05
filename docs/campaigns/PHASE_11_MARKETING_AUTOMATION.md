# Phase 11 – Marketing automation

Date: 2026-12-05  
Status: **Complete** (foundation) — no visual journey builder; no consent-bypassing auto-send.  
Safety follow-up: see [PHASE_12_AUTOMATION_SAFETY_REPORT.md](./PHASE_12_AUTOMATION_SAFETY_REPORT.md) (tenant isolation, suppression, event idempotency, preview guarantees).

## Goal

Event-driven communication journey **planning** on top of existing automation rules, jobs, and WhatsApp/SMS/email send paths.

## Delivered

| Item | Location |
|---|---|
| Journey trigger / action catalog + planners | `src/lib/communications/journey.ts` |
| Trigger aliases (enquiry, visit, price drop, campaign reply, …) | `src/lib/automations/engine.ts` |
| Consent gates for WhatsApp, SMS, email jobs | `executeJob` in engine |
| Plan-based skip (e.g. no consent / opted out) | engine + `result_meta.journey_plan` |
| Fire `lead_created` / site-visit triggers on portal lead create | `src/app/api/leads/route.ts` |
| Dry-run preview API | `POST /api/communications/journey-preview` |
| Dealer UI examples (not a builder) | `/portal/automations` |
| Tests | communications suite journey cases |

## Example journey (welcome)

New lead → check channel consent → send appropriate welcome → assign sales rep → wait 1 day → create callback if unconverted.

Implemented by `planLeadWelcome` / `planCommunicationJourney({ trigger: "new_property_lead", … })`.

## Explicit non-goals (this phase)

- Visual drag-and-drop journey builder  
- Sending without channel consent  
- Bypassing wallet / channel kill switches  
- Production deploy or live promotional blasts  

## How sends still work

1. Trigger fires → `fireAutomationTrigger` enqueues jobs for enabled rules (lead ownership verified; stable `event:` dedupe key).  
2. Worker `processAutomationJobs` runs `executeJob`.  
3. Planner may skip early; channel consent **and** suppression / WhatsApp opt-out are re-checked immediately before any provider send.  
4. Campaign blast billing remains on the communications wallet dispatch path — automation WhatsApp demos do not replace campaign wallet reservation.  
5. Journey preview (`POST /api/communications/journey-preview`) is read-only: no dispatch, no wallet debit, no job insert.

## Next (future)

- Optional visual builder after dispatch/consent/billing remain stable in staging.  
- Full SMS/email automation send adapters with wallet reservation parity.  
