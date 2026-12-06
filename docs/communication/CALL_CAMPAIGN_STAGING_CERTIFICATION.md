# Call Campaign Staging Certification

## Commands

```bash
# Unit + integration (mock)
npm run test:voice

# Certification scenarios (mock) + Exotel skip/health + Phase 2 readiness
npm run test:voice:cert

# Communications regression (must stay green)
npm run test:communications

# Phase 2 staging preflight (no PSTN; never prints secrets)
npm run verify:voice-phase2
```

## Evidence ledger

Table: `voice_certification_evidence`  
Admin UI: `/admin/communication/voice`

| evidence_key | Meaning |
|--------------|---------|
| `automated_voice_suite` | AUTOMATED_TESTED (simulated) |
| `exotel_provider_health` | PROVIDER_SANDBOX_VERIFIED only if sandbox HTTP health succeeds |
| `exotel_webhook_verified` | Signed Exotel callback accepted (never fabricated) |
| `exotel_staging_live_call` | STAGING_LIVE_VERIFIED only with `simulated=false` real Sid |

## Phase 2 readiness flags (admin)

Reported separately — a health check alone must never set Staging Live or Production Ready:

| Flag | Set when |
|------|----------|
| Configuration Ready | Sandbox mode + Exotel creds + webhook secret + DND + dry-run; prod auth off |
| Provider Health Verified | `exotel_provider_health` = PROVIDER_SANDBOX_VERIFIED |
| Webhook Verified | Real signed Exotel webhook evidence (ledger or `voice_webhook_events`) |
| Compliance Ready | `VOICE_DND_ENFORCEMENT` enabled |
| Staging Live Verified | Authorized PSTN evidence only (out of Phase 2 scope) |
| Production Ready | Always false in Phase 2 |

## Phase 2 report (this checkout)

| Item | Value |
|------|-------|
| Staging host used | `local` (developer workstation). No remote staging host credentials in this environment. |
| Preflight started | `2026-12-06T06:01:01.243Z` (`npm run verify:voice-phase2`) |
| Health check timestamp | `2026-12-06T06:01:01.246Z` — skipped (mode not sandbox; no silent mock fallback) |
| Sanitized provider response | `classification=missing_credentials`, `http_attempted=false`, `http_status=null` |
| Signed webhook evidence | **Not obtained** — no provider-generated callback received; none fabricated |
| Config audit | **Not ready** — missing: `VOICE_PROVIDER_MODE`, `EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`, `EXOTEL_SID`, `EXOTEL_WEBHOOK_SECRET`, `VOICE_DND_ENFORCEMENT`, `VOICE_CERTIFICATION_DRY_RUN` |
| Phase 2 verdict | **BLOCKED** |
| Remaining blockers | Configuration Ready; Provider Health; Webhook Verified; Staging Live (Phase 3); Production Ready |

### Operator steps to unblock Phase 2 on staging

1. Load staging-only secrets (never reuse production Exotel keys).
2. Set flags per `.env.staging.example` voice section (`sandbox`, dry-run true, staging/live auth false).
3. Point Exotel staging status callback to `https://<staging-host>/api/webhooks/voice/exotel`.
4. Run Admin → **Audit config**, then **Run Exotel health** (or `npm run verify:voice-phase2`).
5. Trigger Exotel’s official staging/test webhook if available; confirm `exotel_webhook_verified` evidence appears.
6. Do **not** set `VOICE_STAGING_CALL_AUTHORIZED` in this phase.

## Release gates (code checkout)

| Gate | Result |
|------|--------|
| IMPLEMENTED | YES |
| AUTOMATED_TESTED | YES after `npm run test:voice:cert` |
| PROVIDER_SANDBOX_VERIFIED | **BLOCKED** — no Exotel staging secrets in this environment |
| STAGING_LIVE_VERIFIED | **BLOCKED** — out of Phase 2 (no authorized PSTN) |
| PRODUCTION_READY | **NO** |
| green_live_certified | **always false** from mock / Phase 2 |

## Forbidden during certification

- Production deploy  
- Real customer / bulk / PSTN calls  
- Real wallet deductions for automation (`VOICE_CERTIFICATION_DRY_RUN=true`)  
- Fabricated Sid / webhook / Live Certified badges  
- Silent fallback to mock while claiming staging connectivity  

## Regression results (2026-12-06)

| Suite | Result |
|-------|--------|
| `npm run test:voice` | **14/14 pass** |
| `npm run test:voice:cert` | **26/26 pass** (includes Phase 2 readiness) |
| `npm run test:communications` | **41/41 pass** |
| `npm run verify:voice-phase2` | exit 0 — verdict **BLOCKED** (honest; no fabricated green) |
