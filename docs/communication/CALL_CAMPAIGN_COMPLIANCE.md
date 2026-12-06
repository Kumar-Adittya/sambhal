# Call Campaign Compliance

## Pre-dial gates (`src/lib/voice/compliance.ts`)

Every eligibility check writes `voice_compliance_decisions` (phone fingerprint only — no full MSISDN in audit row).

1. Valid dialable phone  
2. Consent — latest `voice_consent_records` wins (including **revocation**), then lead `phone_consent`, then preferences  
3. Suppression / opt-out (`suppression_list` channel `call`, SMS cross-channel)  
4. DND enforcement (`VOICE_DND_ENFORCEMENT`)  
   - `local` — list only  
   - `provider` / `required` — fail closed if approved remote verifier not ready  
5. Permitted calling hours (campaign timezone)  
6. Frequency cap (fingerprint + recipient history)  
7. Entitlements + wallet (unless `VOICE_CERTIFICATION_DRY_RUN`)  
8. PSTN authorization flags  

Failures fail closed (`compliance_error` on unexpected exceptions).

## Explicit prohibitions

- No personal SIM / unofficial GSM gateways  
- No DND bypass  
- No unsolicited robocalling  
- No dispatch when required DND verification is unavailable  

## Recording

- Stored on `voice_call_recordings` with tenant `account_id`  
- Access must remain tenant-scoped  
- Disclosure / retention still operator-configured before production  

## TRAI / UCC

Local consent + suppression are enforced. National DND registry sync is **not** implemented.  
With `VOICE_DND_ENFORCEMENT=local`, promotional automated calling remains a **production blocker** until an authorized compliance process exists.
