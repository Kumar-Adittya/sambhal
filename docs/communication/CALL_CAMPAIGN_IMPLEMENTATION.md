# Call Campaign Implementation Status

## Release classification (honest)

| Status | State |
|--------|-------|
| IMPLEMENTED | **YES** — voice domain, Exotel adapter, dispatch, webhooks, portal/admin |
| AUTOMATED_TESTED | **YES** after `npm run test:voice` + `npm run test:voice:cert` |
| PROVIDER_SANDBOX_VERIFIED | **BLOCKED** until Exotel staging credentials + sandbox HTTP health evidence |
| STAGING_LIVE_VERIFIED | **BLOCKED** until `VOICE_STAGING_CALL_AUTHORIZED=true` + operator-approved test call |
| PRODUCTION_READY | **NO** |
| BLOCKED | See `BLOCKERS_AND_OPERATOR_ACTIONS.md` (voice section) |

Mock suites never flip Live Certified / PRODUCTION_READY.

## Key modules

| Area | Path |
|------|------|
| Schema | `migrations/028_voice_campaigns.sql`, `029_voice_certification.sql` |
| Provider | `src/lib/voice/provider.ts`, `adapters/exotel.ts`, `adapters/mock.ts` |
| Compliance | `src/lib/voice/compliance.ts` (+ decision audit) |
| Engine | `src/lib/voice/engine.ts` (idempotent dispatch, dry-run wallet) |
| Certification | `src/lib/voice/certification.ts` |
| Admin | `/admin/communication/voice` |

## Staging vs live gates

- `VOICE_PROVIDER_MODE=sandbox` enables Exotel HTTP (health / status).
- PSTN dials in sandbox require `VOICE_STAGING_CALL_AUTHORIZED=true`.
- Production PSTN requires `VOICE_PROVIDER_MODE=live` + `VOICE_LIVE_AUTHORIZED=true`.
- `VOICE_CERTIFICATION_DRY_RUN=true` skips wallet deductions for certification automation.
