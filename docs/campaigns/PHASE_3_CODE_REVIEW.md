# Phase 3 — Campaign management code review

Date: 2026-12-05.

## Scope reviewed

Frontend portal campaigns UI, `/api/campaigns`, `/api/communications/*`, admin wallet/pricing, migration 021, wallet/dispatch/providers, WhatsApp campaign sender alignment, webhooks, tests, lint, typecheck, build.

## Issues found and fixed

| Area | Issue | Fix |
|---|---|---|
| Authorization | SMS/email launches skipped plan campaign limits | `assertCanCreateMessageCampaign` gates all message channels |
| API | Paused campaigns could not be cancelled | Cancel accepts `paused` |
| API | Resume always forced `sending` | Future `scheduled_at` resumes to `scheduled` |
| API | Invalid JSON could 500 | POST/PATCH/DELETE return 400 `invalid_json` |
| Tenant isolation | Final campaign reload omitted `account_id` | Scoped by session account |
| Tenant isolation | WA delivery events matched only on provider id | `applyProviderEvent` accepts and checks `accountId` |
| Frontend | WhatsApp stats used `accepted` while API returned `sent`/`demo` | API returns `accepted`; UI falls back to sent+demo |
| Frontend / API | Browser `type=time` can send `HH:MM:SS` | `normalizeClock` |
| Billing | Admin wallet double-submit used `Date.now()` keys | Stable idempotency key; optional client key |
| Dispatch | Options/estimate applied after SMS send path | Options and estimate persisted before dispatch |
| Migration | Unique audience indexes could fail on duplicates | Dedupe deletes before creating indexes |
| Build | `prisma/seed.ts` broke Next typecheck without `@prisma/client` | Exclude `prisma/` from app `tsconfig.json` |

## Verification

| Check | Result |
|---|---|
| `npm run test:communications` | 16 pass |
| `npm run test:whatsapp` | 12 pass |
| `npm run test:billing` | 23 pass |
| ESLint on campaign paths | Clean |
| `tsc` / Next typecheck | Clean for app sources |
| `npm run build` | Success |

## Remaining non-blockers for Phase 3 UI

- Live MSG91 / SES / Embedded Signup remain blocked elsewhere.
- Campaign UI is an extension of `/portal/campaigns`, not a separate five-step wizard.
- Razorpay wallet top-up is still out of scope for this phase.
