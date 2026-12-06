# Call Campaign Architecture

## Placement

Call campaigns are a **parallel voice domain** beside WhatsApp/SMS/email message campaigns.

- Message campaigns remain at `/portal/campaigns` (`marketing_campaigns`).
- Voice campaigns live under `/portal/communication/*` and `voice_*` tables.
- Shared reuse: leads CRM, `audience_segments`, wallet patterns, worker leases, entitlements, consent ledger concepts.

## Runtime diagram

```text
Portal wizard / agent queue
        │
        ▼
 /api/voice/*  ── compliance gates ── voice engine
        │                                 │
        │                                 ├── VoiceProvider adapter (mock|exotel|stubs)
        │                                 ├── voice_calls / recipients
        │                                 └── lead_activities (CRM)
        ▼
 /api/webhooks/voice/:provider  (tenant resolved from provider_call_id)
 /api/webhooks/voice-dispatch   (lease: voice_dispatch)
```

## Modes

| Mode | Entitlement | Execution |
|------|-------------|-----------|
| `agent_assisted` | `call_campaigns` + `agent_calling` | Agent claim lock + click-to-call |
| `automated` | + `automated_voice_campaigns` | Cron dialer with concurrency / retries |
| `ivr` | + `ivr_builder` | Same dialer; IVR flow validated vs provider features |

## Provider mode

- `VOICE_PROVIDER_MODE=mock|sandbox|live` (default `mock`)
- Live PSTN also requires `VOICE_LIVE_AUTHORIZED=true`
- Default provider id: `VOICE_DEFAULT_PROVIDER` (default `mock`)

## Non-goals

- Does not alter message campaign CHECK constraints or `communications_dispatch`.
- Does not fabricate provider success for Exotel/Knowlarity/etc. without credentials + live mode.
- Does not bypass TRAI/DND/consent.
