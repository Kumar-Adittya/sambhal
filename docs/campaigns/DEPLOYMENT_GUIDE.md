# Deployment guide

This change is not a production launch. Apply it only with a reviewed database backup.

For controlled staging (host, secrets, cron, live proofs): see [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md).  
Final staging status: [`STAGING_EXECUTION_REPORT.md`](./STAGING_EXECUTION_REPORT.md) — live proofs **BLOCKED** until credentials exist.

## Database

For Postgres:

```bash
npm run migrate
```

`scripts/migrate.mjs` runs new files in `migrations/`, including `021_communication_platform.sql`. PGlite local dev applies the same file on process start. Restart `npm run dev` after pulling the migration so the in-memory database is recreated.

The Prisma copy is `prisma/migrations/20261205160000_communication_platform`. The running app does not execute Prisma migrations unless you use `npm run prisma:deploy`.

## Environment

Do not commit `.env`.

Mock development needs no provider keys. Set `COMMUNICATIONS_PROVIDER_MODE=mock` on test and demo hosts that must not call vendors.

Live SMS, still unverified:

```bash
MSG91_AUTH_KEY=
MSG91_SENDER_ID=
MSG91_TEMPLATE_ID=
MSG91_WEBHOOK_SECRET=
```

Live email (SES SDK wired; requires verified identity + staging proof before enable):

```bash
SES_FROM_EMAIL=
SES_WEBHOOK_SECRET=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_REGION=
```

Keep channels out of `COMMUNICATIONS_ENABLED_CHANNELS` until Live Provider Verified.

WhatsApp signature:

```bash
WHATSAPP_APP_SECRET=
WHATSAPP_REQUIRE_SIGNATURE=1
```

Scheduled dispatch:

```bash
COMM_DISPATCH_SECRET=
```

Call `POST /api/webhooks/communications-dispatch` with header `x-sambhal-webhook-secret`. The route processes due SMS and email campaigns in batches of 20 campaigns and 20 recipients. Call it again until queues drain. It will not send during quiet hours or after `options.expires_at`.

## Wallet

Seed prices are low placeholder rows. Insert a current `provider_pricing` version from `/api/admin/communications/pricing` before any live send. Credit a dealer wallet from `/admin/billing` only with a written reason.

## Feature flags

`COMMUNICATIONS_PROVIDER_MODE=mock` is the flag that keeps vendor calls off. There is no separate half-built UI flag. The campaign screen shows the live-provider status in the overview copy.

## Rollback

The migration is additive apart from the campaign status check, which now allows `paused`, and the consent channel check, which now allows `sms`. Rolling back the application code before dropping the new tables is safe. Do not drop `usage_records`; that table belongs to subscriptions. The new charge table is `communication_usage`.
