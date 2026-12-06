# Phase 14 — Production rollout preparation

**Date:** 2026-12-06  
**Mode:** Preparation only. **No deployment. No production migrations. No push.**

---

## 14.1 Deployment readiness checklist

| Step | Owner | Status |
|------|-------|--------|
| `npx tsc --noEmit` PASS | Eng | Local gate |
| `npm run lint` PASS | Eng | Local gate |
| `npm run test:whatsapp` PASS | Eng | Local gate |
| `npm run test:communications` PASS | Eng | Local gate |
| Safe build `SKIP_DB_MIGRATE=1 npm run build` | Eng | Run before release candidate |
| Env inventory reviewed (Phase 13) | Ops | Pending |
| Secrets in platform vault | Ops | Pending |
| Monitoring / error reporting live | Ops | Pending |
| Support escalation contacts | Ops | Pending |

### Deployment sequence (when authorized)

1. Backup production database  
2. Deploy application build that expects migrations ≤035  
3. Apply migrations `030`→`035` via authorized migrate job  
4. Health checks (`/admin/whatsapp`, webhook GET challenge)  
5. Smoke: demo tenant send + inbox read  
6. Enable channels gradually via `COMMUNICATIONS_ENABLED_CHANNELS`  
7. Monitor wallet / error rates  

### Rollback

1. Disable channels / set provider mode mock if needed  
2. Revert app deploy to previous build  
3. Do **not** casually drop additive WA tables; prefer feature disable  
4. Wallet: stop dispatch; reconcile reserved rows with `reclaimInterruptedMessageSends`

---

## 14.2 Migration safety (030–035)

| Migration | Purpose | Idempotent? | Notes |
|-----------|---------|-------------|-------|
| 030 | Platform Meta admin | Yes | |
| 031 | Admin suspension | Yes | Mandatory for gates |
| 032 | Multi-connection + webhook skeleton | Yes | Backfill |
| 033 | OAuth composite FK + repair | Yes | `conrelid` scoped |
| 034 | Gateway/campaign/webhook harden | Yes | |
| 035 | Billing pricing/wallet | Yes | Refund type; category seeds as **draft** |

**Compatibility:** Additive; legacy `account_wa` / `wa_credentials` retained.  
**Backfill:** `ensureWaMultiConnectionBackfill` / reconcile helpers.  
**Do not execute against production in this phase.**

---

## 14.3 Rollout strategy

1. Internal dogfood tenants  
2. Restricted pilot (allowlisted phones)  
3. Gradual tenant enablement (entitlements + channel flags)  
4. Message-volume limits (`COMM_STAGING_MAX_BATCH` / rate limits)  
5. Wallet top-up remains **off** until `COMMUNICATIONS_WALLET_TOPUP_ENABLED=1` + Razorpay verified  
6. Monitoring thresholds: webhook 5xx, wallet insufficient_balance spikes, Graph errors  
7. Emergency disable: set `COMMUNICATIONS_ENABLED_CHANNELS=none` or provider mode mock  

---

## 14.4 Production go / no-go

Production readiness requires **all** of:

- [ ] Automated tests passed on release candidate  
- [ ] Staging verification completed (Phase 13 gate)  
- [ ] Meta live verification completed with evidence  
- [ ] Provider credentials verified (WA, SMS, email, voice, Razorpay as used)  
- [ ] DB migrations reviewed and applied via authorized process  
- [ ] Security checks passed (signature, tenant isolation, no secret logs)  
- [ ] Backup + rollback verified  
- [ ] Billing/wallet verified on staging  
- [ ] Monitoring operational  
- [ ] **Explicit human approval for deployment**

**PRODUCTION_READINESS: NOT READY** — code may be complete locally, but external gates are open.

---

## Safe build reminder

```bash
env -u DATABASE_URL SKIP_DB_MIGRATE=1 npm run build
```

Load harness (mock only):

```bash
env -u DATABASE_URL LOAD_WEBHOOKS=200 LOAD_WALLET=100 npx tsx scripts/whatsapp-load-harness.ts
```
