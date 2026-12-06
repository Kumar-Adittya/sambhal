# Call Campaign Provider Setup (Exotel)

## Environment variables (never commit secrets)

| Variable | Purpose |
|----------|---------|
| `EXOTEL_API_KEY` | API key |
| `EXOTEL_API_TOKEN` | API token |
| `EXOTEL_SID` | Account SID |
| `EXOTEL_SUBDOMAIN` | Optional (default `api`) |
| `EXOTEL_CALLER_ID` | Approved CLI / ExoPhone |
| `EXOTEL_WEBHOOK_SECRET` | HMAC secret for webhook verification |
| `VOICE_PROVIDER_MODE` | `mock` \| `sandbox` \| `live` |
| `VOICE_STAGING_CALL_AUTHORIZED` | Must be `true` for sandbox PSTN |
| `VOICE_LIVE_AUTHORIZED` | Must be `true` for production PSTN |
| `VOICE_CERTIFICATION_DRY_RUN` | Skip wallet debit during cert automation |
| `VOICE_DND_ENFORCEMENT` | `local` \| `provider` \| `required` |

Tenant credentials may also be stored encrypted via Voice Settings / `voice_provider_credentials`.

## Webhook

`POST /api/webhooks/voice/exotel`

- Tenant resolved from `provider_call_id` → `voice_calls` (not body account_id).
- Signature required in sandbox/live when secret configured; missing secret fails closed in non-mock modes.

## Health check

Admin → Voice ops → **Run Exotel health** (Account GET).  
Records `exotel_provider_health` evidence. Does **not** place calls.

## Authorized staging call procedure

1. Set `VOICE_PROVIDER_MODE=sandbox`.
2. Configure Exotel staging credentials.
3. Confirm webhook URL reachable + secret.
4. Operator explicitly sets `VOICE_STAGING_CALL_AUTHORIZED=true`.
5. Place a **single** approved test call to an owned number.
6. Record evidence with `simulated=false` only after real Sid + webhook observed.
7. Unset staging dial authorization when finished.
