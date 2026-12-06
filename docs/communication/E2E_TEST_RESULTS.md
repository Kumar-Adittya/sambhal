# Call Campaign E2E / Automated Results

**Date:** 2026-12-06  
**Rule:** Mock results ≠ provider sandbox ≠ staging live.

| Suite | Command | Pass | Fail |
|-------|---------|-----:|-----:|
| Voice unit + integration | `npm run test:voice` | 14 | 0 |
| Voice certification (+ Exotel optional skip) | `npm run test:voice:cert` | 18 | 0 |
| Communications regression | `npm run test:communications` | 41 | 0 (prior) |

## Provider sandbox evidence

**None** — Exotel credentials not present; optional sandbox test correctly reports blocked/skip without fabricating PASS.

## Staging live evidence

**None** — `VOICE_STAGING_CALL_AUTHORIZED` not set; no PSTN calls placed.
