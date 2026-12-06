# Call Campaign Compliance

## Pre-dial gates (`src/lib/voice/compliance.ts`)

1. Valid dialable phone (normalized)
2. Phone consent (`leads.phone_consent` / `communication_preferences.phone_opt_in` / `voice_consent_records`)
3. Suppression (`suppression_list` channel `call`, plus cross-channel SMS address match)
4. Permitted calling hours in campaign timezone
5. Per-recipient frequency cap (default 3 / 24h)
6. Entitlements + wallet reserve when pricing configured
7. Live dial blocked unless `VOICE_PROVIDER_MODE=live` and `VOICE_LIVE_AUTHORIZED=true`

## Explicit prohibitions

- No personal SIM / unauthorized GSM gateway routing
- No DND bypass
- No unsolicited robocalling
- Automated/IVR requires plan entitlement + campaign approval

## Recording

- `voice_call_recordings` stores provider URL / storage key
- Access restricted via authenticated APIs
- Disclosure / retention policies must be configured per tenant before enabling live recording retrieval

## TRAI / UCC

Local consent + suppression are enforced. National DND registry sync is **not** implemented until an authorized data source and legal process are available. Document this as a go-live blocker for promotional automated calling.
