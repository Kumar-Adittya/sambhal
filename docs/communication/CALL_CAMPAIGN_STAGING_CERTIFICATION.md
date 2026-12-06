# Call Campaign Staging Certification

## Commands

```bash
# Unit + integration (mock)
npm run test:voice

# Certification scenarios (mock) + optional Exotel skip/health
npm run test:voice:cert

# Communications regression (must stay green)
npm run test:communications
```

## Evidence ledger

Table: `voice_certification_evidence`  
Admin UI: `/admin/communication/voice`

| evidence_key | Meaning |
|--------------|---------|
| `automated_voice_suite` | AUTOMATED_TESTED (simulated) |
| `exotel_provider_health` | PROVIDER_SANDBOX_VERIFIED only if non-mock HTTP succeeds |
| `exotel_staging_live_call` | STAGING_LIVE_VERIFIED only with `simulated=false` real Sid |

## Current verdict (code checkout)

| Gate | Result |
|------|--------|
| IMPLEMENTED | YES |
| AUTOMATED_TESTED | **YES** — `npm run test:voice` 14/14; `npm run test:voice:cert` 18/18 |
| PROVIDER_SANDBOX_VERIFIED | **BLOCKED** — no Exotel staging secrets in this environment |
| STAGING_LIVE_VERIFIED | **BLOCKED** — no authorized PSTN |
| PRODUCTION_READY | **NO** |
| green_live_certified | **always false** from mock |

## Provider sandbox evidence

None fabricated. When operators supply `EXOTEL_*` + `VOICE_PROVIDER_MODE=sandbox`, run Admin **Run Exotel health** and attach the evidence row / HTTP status.

## Forbidden during certification

- Production deploy  
- Real customer / bulk calls  
- Real wallet deductions for automation (`VOICE_CERTIFICATION_DRY_RUN=true`)  
- Fabricated Sid / webhook / Live Certified badges  
