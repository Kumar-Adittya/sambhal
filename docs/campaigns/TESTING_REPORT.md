# Testing report

Date: 2026-12-05 (updated after staging execution).

## Communications suite

```bash
npm run test:communications
```

Result: **21 passed, 0 failed.**

Added / confirmed in staging execution:

- Cancelled campaign does not dispatch or spend
- `COMMUNICATIONS_ENABLED_CHANNELS` kill switch defers SMS and disables WA queue
- Staging allowlist + `COMM_STAGING_MAX_BATCH` enforcement
- Dispatch / webhook shared-secret compare helper
- DB transaction rollback leaves no committed wallet row
- Mock accept never bills; reclaim / duplicate events / pause (prior)

## Simulated load

```bash
env -u DATABASE_URL COMMUNICATIONS_PROVIDER_MODE=mock LOAD_RECIPIENTS=10000 LOAD_BATCH=50 \
  npx tsx scripts/communications-load-sim.ts
# or: npm run test:communications-load:10k
```

Result: 10,000 accepted, `simulated_not_billable: 10000`, `wallet_balance_paise: 50000000` (no debit).

1,000-recipient smoke: `npm run test:communications-load`.

## Staging preflight

```bash
npm run verify:communications-staging
```

Result: PASS helpers (signatures, kill switch, allowlist, dispatch secret). Provider credentials absent in local agent env — expected; staging host secrets still required.

## Other regression notes (earlier phases)

- `npm run test:whatsapp` — 12 passed (prior)
- `npm run test:billing` — 23 passed (prior)
- Privacy integration: 2 passed (prior)

## Cases covered

- GSM-7, concatenated GSM-7, Unicode segments, and the euro extension character.
- Provider, markup, and 18 percent tax rounding.
- Overnight quiet hours in `Asia/Kolkata`.
- Meta HMAC signature acceptance and rejection.
- Welcome journey skips when no channel consent exists and does not create a callback after conversion.
- Live SMS without a DLT template id fails and does not call the network.
- Live email without complete SES config fails honestly (`simulated: false`).
- Wallet credit is idempotent. A debit larger than the balance is rejected. The other tenant stays at zero.
- A consented SMS is mock-accepted and is not stored as delivered; wallet unchanged.
- Dispatching the same campaign again does not charge again.
- A delivery webhook moves the row to `delivered`. The same event id does not apply twice.
- Missing SMS consent skips the recipient and does not spend.
- An empty wallet leaves the recipient queued.
- An audience filter on one tenant does not return another tenant's lead.
- A newer pricing row replaces the seed price.
- Paused and cancelled campaigns do not send or spend.
- Channel kill switches and staging allowlist/batch limits.
- Interrupted `calling` reclaim → `reconcile`.
- Failed DB transaction rolls back.

## Not covered / BLOCKED

- A real MSG91, SES, or Meta HTTP send on staging.
- Razorpay Checkout with test or live keys.
- Staging host cron hitting `/api/webhooks/communications-dispatch` with production-like secrets.
- Full browser launch UX walkthrough in this pass.

See [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md) and [`LIVE_PROVIDER_PROOF_PROCEDURES.md`](./LIVE_PROVIDER_PROOF_PROCEDURES.md).
