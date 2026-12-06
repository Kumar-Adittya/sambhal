# Call Campaign Test Results

Date: 2026-12-06

## Automated

Command: `npm run test:voice`

| Suite | Result |
|-------|--------|
| voice campaign integration (agent claim → mock CTC → disposition → CRM) | PASS |
| automated mock dispatch | PASS |
| phone normalize / mask | PASS |
| calling hours | PASS |
| IVR validation | PASS |
| mock / stub providers | PASS |
| live dial gate | PASS |

**14/14 passed.**

## Communications regression

`npm run test:communications` — **41/41 passed** (WA/SMS/email paths untouched).

## Live / staging PSTN

**BLOCKED** — no operator-authorized Exotel (or other) credentials, no `VOICE_LIVE_AUTHORIZED=true`, no staging call evidence.

Do not treat mock simulated calls as production verification.
