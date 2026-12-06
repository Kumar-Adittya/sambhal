# Call Campaign — Blockers & Operator Actions

Canonical platform tracker also updated in [`docs/production/BLOCKERS_AND_OPERATOR_ACTIONS.md`](../production/BLOCKERS_AND_OPERATOR_ACTIONS.md).

## Current blockers

| Gate | Status | Why |
|------|--------|-----|
| PROVIDER_SANDBOX_VERIFIED | BLOCKED | No `EXOTEL_*` staging credentials in this environment |
| STAGING_LIVE_VERIFIED | BLOCKED | No `VOICE_STAGING_CALL_AUTHORIZED` + no approved test call |
| PRODUCTION_READY | BLOCKED | Needs staging live + TRAI/DND authorized process + deploy approval |
| DND registry | BLOCKED | Local suppression only unless operator configures approved verifier |

## Exact operator actions

1. Create Exotel staging account / obtain API key, token, SID, approved caller ID.  
2. Set staging env: `VOICE_PROVIDER_MODE=sandbox`, `EXOTEL_*`, `EXOTEL_WEBHOOK_SECRET`.  
3. Point Exotel status callback to `https://<staging-host>/api/webhooks/voice/exotel`.  
4. Open `/admin/communication/voice` → **Run Exotel health** (no call). Confirm evidence status `PROVIDER_SANDBOX_VERIFIED`.  
5. For a single owned-number PSTN test: set `VOICE_STAGING_CALL_AUTHORIZED=true`, dial once, confirm webhook + Sid, record `exotel_staging_live_call` with `simulated=false`, then unset the flag.  
6. Engage compliance for DND/UCC process before any promotional automated volume.  
7. Do **not** enable production dials without separate `VOICE_LIVE_AUTHORIZED` + deploy approval.

## Recommended next release phase

**Phase:** Provider sandbox verification on staging host (health + webhook signature), still no customer traffic.  
Defer STAGING_LIVE_VERIFIED until explicit operator approval for one test call.
