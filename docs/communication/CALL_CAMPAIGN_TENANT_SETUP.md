# Call Campaign Tenant Setup

1. Ensure plan/override enables `call_campaigns` (Growth+ defaults include agent calling; automated/IVR from Business+).
2. Enable additional flags as needed: `agent_calling`, `automated_voice_campaigns`, `ivr_builder`, `call_recordings`, `call_analytics`.
3. Fund communications wallet (call attempts debit via `provider_pricing` channel `call`).
4. Capture phone consent on leads (`phone_consent`) or preferences (`phone_opt_in`).
5. Open **Voice Settings** → save provider credentials (encrypted) or keep mock.
6. Create campaign via wizard → audience → script → schedule → **Approve**.
7. Agent-assisted: open **Agent queue**, claim, click-to-call (mock by default).
8. Automated: after approval, set status RUNNING; cron `/api/webhooks/voice-dispatch` dials mock/sandbox.

## Environment variables

| Variable | Purpose |
|----------|---------|
| `VOICE_PROVIDER_MODE` | `mock` (default) \| `sandbox` \| `live` |
| `VOICE_LIVE_AUTHORIZED` | Must be `true` for live PSTN |
| `VOICE_DEFAULT_PROVIDER` | Default `mock` |
| `VOICE_DISPATCH_SECRET` | Optional; falls back to COMM/CRON secrets |
| `VOICE_DEFAULT_HOURS_START` / `_END` | Default calling window |
