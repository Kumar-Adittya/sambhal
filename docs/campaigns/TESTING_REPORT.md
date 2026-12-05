# Testing report

Date: 2026-12-05.

Command:

```bash
env -u DATABASE_URL COMMUNICATIONS_PROVIDER_MODE=mock \
  npx tsx --test --test-concurrency=1 \
  src/lib/communications/__tests__/communications.test.ts
```

Result: 16 passed, 0 failed.

Added coverage after audit validation:

- Explicit WhatsApp promotional opt-in (general lead consent is not enough)
- WhatsApp wallet reservation with accepted-not-delivered demo status
- Reclaim of stale `calling` rows to `reconcile`
- Quiet-hour clock normalization (`09:00:00` → `09:00`)

Regression suites run during Phase 3 review:

- `npm run test:whatsapp` — 12 passed
- `npm run test:billing` — 23 passed
- `npm run build` — success after excluding `prisma/` from the Next.js tsconfig (seed imports `@prisma/client`, which is not present in this workspace install)

Privacy regression:

```bash
env -u DATABASE_URL npx tsx --test --test-concurrency=1 \
  src/lib/privacy/__tests__/*.integration.test.ts
```

Result: 2 passed, 0 failed.

`npx tsc --noEmit` reports no errors in the new communication files. `prisma/seed.ts` still fails to resolve `@prisma/client` in this workspace. That error predates this change.

## Cases covered

- GSM-7, concatenated GSM-7, Unicode segments, and the euro extension character.
- Provider, markup, and 18 percent tax rounding.
- Overnight quiet hours in `Asia/Kolkata`.
- Meta HMAC signature acceptance and rejection.
- Welcome journey skips when no channel consent exists and does not create a callback after conversion.
- Live SMS without a DLT template id fails and does not call the network.
- Live email mode returns `ses_live_not_enabled` and `simulated: false`.
- Wallet credit is idempotent. A debit larger than the balance is rejected. The other tenant stays at zero.
- A consented SMS is mock-accepted, costs 24 paise at the seed price, and is not stored as delivered.
- Dispatching the same campaign again does not charge again.
- A delivery webhook moves the row to `delivered`. The same event id does not apply twice.
- Missing SMS consent skips the recipient and does not spend.
- An empty wallet leaves the recipient queued.
- An audience filter on one tenant does not return another tenant's lead.
- A newer pricing row replaces the seed price.
- A paused campaign does not send or spend.

## Not covered

- A real MSG91, SES, or Meta HTTP call.
- Razorpay wallet payment webhooks.
- A full browser launch. The embedded browser did not submit the login form. A signed-in request to `/portal/campaigns` returned 200 and included the wallet total, quiet hours, and the launch confirmation. `POST /api/communications/estimate` returned 47 paise for two GSM-7 SMS messages and `sufficient: false` on a zero balance. `/admin/billing` included the wallet adjustment form.
- 10,000-recipient throughput.
- Cross-tenant HTTP tests against the running server. Isolation was tested through the query functions with two seeded accounts.
