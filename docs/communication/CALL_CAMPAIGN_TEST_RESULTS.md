# Call Campaign Test Results

Date: 2026-12-06 (Exotel staging certification milestone)

## Automated (mock)

| Command | Result |
|---------|--------|
| `npm run test:voice` | **14/14 pass** |
| `npm run test:voice:cert` | **18/18 pass** |
| `npm run test:communications` | **41/41 pass** (regression; WA/SMS/email untouched) |

## Live / staging PSTN / Exotel HTTP

**BLOCKED** — no operator Exotel staging secrets; no `VOICE_STAGING_CALL_AUTHORIZED`; no fabricated Sid evidence.

Do not treat mock simulated calls as PRODUCTION_READY or Live Certified.
