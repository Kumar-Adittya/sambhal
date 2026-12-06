# Blockers and Operator Actions

**Updated:** 2026-12-06 (production hardening milestone)  
**Platform go-live decision:** **NOT READY** for full live WhatsApp/campaigns/portals/ads — engineering P0s for billing tests, object storage, and dispatch cron are **resolved in code**; provider/credential blockers remain.

---

## Tracker (post-hardening)

| Description | Root cause | Required implementation | External dependency | Owner | Priority | Test evidence | Final status |
|-------------|------------|-------------------------|---------------------|-------|----------|---------------|--------------|
| Billing suite cancelled without admin | Empty-DB bootstrap skipped when `BOOTSTRAP_ADMIN_PASSWORD` unset | `test:billing` injects bootstrap env; Phase 9 creates admin fallback | None | Engineering | P0 | `npm run test:billing` → **23/23 pass** | **IMPLEMENTED** / **AUTOMATED_TESTED** |
| Attachments in DB base64 | No object store | Local + S3 drivers; inbox uses `storage_key`; signed download proxy | S3 bucket for prod | Engineering / DevOps | P1 | `npm run test:storage` → **3/3 pass** | **IMPLEMENTED** / **AUTOMATED_TESTED** (S3 **BLOCKED** until bucket/credentials) |
| No managed cron for dispatch | Empty `vercel.json` crons | Vercel cron every 5m + worker lease + entitlement gates | `COMM_DISPATCH_SECRET` or `CRON_SECRET` on host | Engineering / DevOps | P0 | Unit lease tests; communications suite green | **IMPLEMENTED** (cron config) / ops must set secrets — **BLOCKED** live until secret + enable |
| No Meta/WhatsApp secrets on Vercel | Operator | Staging env vars | Meta | DevOps + Meta admin | P0 | Prior audit | **BLOCKED** |
| No real Meta staging traffic | No credentials | Probe + webhook + template evidence | Meta test WABA | Ops | P0 | Evidence ledger empty for live | **BLOCKED** |
| Portal partner APIs | Placeholders | Partner approval + real adapters | Portal partners | Business | P0 | Portals fixture 94 pass | **BLOCKED** live publish |
| MSG91 / SES not configured | Secrets absent | Sandbox then live | Providers | DevOps | P0 | Mock communications 41 pass | **BLOCKED** live |
| Staging/prod secret separation | Ops | Dedicated staging project/env | Vercel | DevOps | P0 | — | **BLOCKED** (ops) |
| Meta Ads spend | Policy | Explicit approval + test ad account | Meta | Operator | P1 | — | **BLOCKED** |
| Embedded Signup App Review | Meta | config_id + permissions | Meta | Meta admin | P1 | — | **BLOCKED** |
| Custom microsite domains | Product | DNS plan | DNS | Product/DevOps | P2 | — | **NOT_IMPLEMENTED** |
| Google Sheets sync | Schema only | Implement or remove claims | Google | Product | P2 | — | **NOT_IMPLEMENTED** |
| Call campaigns / Exotel staging | No staging secrets; no authorized PSTN | Health check + optional staging dial evidence | Exotel + TRAI/DND process | DevOps + Compliance | P1 | `npm run test:voice` / `test:voice:cert` mock green | **IMPLEMENTED** / **AUTOMATED_TESTED**; sandbox+live **BLOCKED** |

---

## Voice / Exotel operator actions

| Action | Owner | Notes |
|--------|-------|-------|
| Provide Exotel staging `EXOTEL_API_KEY` / `TOKEN` / `SID` / `CALLER_ID` / webhook secret | DevOps | Never commit to git |
| Set `VOICE_PROVIDER_MODE=sandbox` on staging | DevOps | Enables provider HTTP health |
| Run Admin → Voice → **Run Exotel health** | Ops | Records PROVIDER_SANDBOX_VERIFIED only on real HTTP success |
| Approve single test PSTN (`VOICE_STAGING_CALL_AUTHORIZED=true`) | Operator | Owned number only; then unset |
| Decide DND registry / authorized compliance process | Compliance | `VOICE_DND_ENFORCEMENT=local` blocks PRODUCTION_READY for promo voice |
| Set `VOICE_DISPATCH_SECRET` or reuse cron secret | DevOps | Cron path `/api/webhooks/voice-dispatch` |

Docs: [`docs/communication/CALL_CAMPAIGN_STAGING_CERTIFICATION.md`](../communication/CALL_CAMPAIGN_STAGING_CERTIFICATION.md)

---

## P0 — Still blocks PRODUCTION_READY (channels)

| Blocker | Who | Action |
|---------|-----|--------|
| No Meta/WhatsApp secrets on Vercel | DevOps + Meta admin | Staging secrets + signature enforcement |
| No real Meta staging traffic evidence | Ops | Test WABA; `/admin/whatsapp` ledger |
| Portal partner APIs unauthorized | Business | Partner access; keep `awaiting_approval` until then |
| Communications providers unconfigured | DevOps | MSG91 + SES sandbox first |
| Dispatch cron secrets | DevOps | Set `COMM_DISPATCH_SECRET` / `CRON_SECRET`; confirm Vercel cron hits endpoint |
| Staging vs production separation | DevOps | Separate DB + secrets |

---

## Engineering resolved this milestone

1. **Billing stabilization** — harness + admin fallback; Razorpay webhook idempotency already covered in Phase 7 tests.  
2. **Object storage** — `OBJECT_STORAGE_DRIVER=local|s3`; migration `027`; inbox upload/download paths.  
3. **Dispatch infrastructure** — Vercel cron, `worker_leases`, entitlement/lifecycle gates, dual auth header for cron.

---

## Remaining before onboarding real dealers (channels)

1. Staging WA Live Certified evidence (or defer WA).  
2. Portal test lead with partner credentials (or defer).  
3. Razorpay **test mode** keys for payment E2E (no real charges).  
4. Configure S3 for production attachments.  
5. Confirm cron executes with secret.  
6. Explicit approval for production channel enablement.

**CRM + listings + microsite** remain the safest limited pilot with channels fail-closed.
