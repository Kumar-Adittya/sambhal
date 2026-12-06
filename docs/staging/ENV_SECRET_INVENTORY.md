# Environment & secret inventory (staging)

Values are **never** committed or printed. Presence checks: `npm run validate:staging-env` (add `STAGING_STRICT=1` on staging hosts).

| Name | Purpose | Required | Environments | Validation rule | Classification |
|------|---------|----------|--------------|-----------------|----------------|
| `DATABASE_URL` | Postgres | Always on staging | staging, production | `postgresql://` reachable | Secret |
| `DATABASE_URL_UNPOOLED` | Migrations | Optional | staging, production | Unpooled preferred for DDL | Secret |
| `APP_ORIGIN` | Public HTTPS origin | Staging live | staging, production | `https://…` | Non-secret |
| `NEXT_PUBLIC_APP_URL` | Public URL fallback | Optional | all | Same as APP_ORIGIN | Non-secret |
| `NODE_ENV` | Runtime | Staging live | staging, production | `production` on hosts | Non-secret |
| `VERCEL_ENV` | Vercel lane | Optional | Vercel | `preview` / `production` | Non-secret |
| `PORTAL_CREDENTIALS_KEY` | Encrypt provider creds | Always | all non-demo hosts | ≥16 chars, not weak | Secret |
| `PORTAL_WEBHOOK_SECRET` | Portal webhooks | When portals live | staging, production | ≥16 chars | Secret |
| `COMMUNICATIONS_PROVIDER_MODE` | mock\|live | Staging live | all | `live` on staging; mock forbidden prod-like | Non-secret |
| `COMMUNICATIONS_ENABLED_CHANNELS` | Channel gate | Staging live | staging, production | `none` until verified | Non-secret |
| `COMM_DISPATCH_SECRET` | Dispatch cron | Staging live | staging, production | ≥16 chars | Secret |
| `CRON_SECRET` | Vercel Cron Bearer | Optional | Vercel | ≥16 chars | Secret |
| `VOICE_DISPATCH_SECRET` | Voice cron | Optional | staging, production | Falls back to COMM/CRON | Secret |
| `COMM_STAGING_*` | Allowlists / batch | Staging proofs | staging | Phones/emails allowlisted | Mixed |
| `COMMUNICATIONS_WALLET_TOPUP_ENABLED` | Dealer Checkout | Optional | staging, production | Default `0` | Non-secret |
| `WHATSAPP_APP_SECRET` | Webhook HMAC | When WA enabled | staging, production | Required; signature fail-closed | Secret |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` / `WHATSAPP_VERIFY_TOKEN` | Verify challenge | When WA enabled | staging, production | Matches Meta console | Secret |
| `WHATSAPP_REQUIRE_SIGNATURE` | Force HMAC | Staging live | staging, production | `1` | Non-secret |
| `META_APP_ID` / `META_APP_SECRET` / `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` | Embedded Signup | Optional | staging, production | Required for ES | Mixed |
| `MSG91_*` | SMS | When sms enabled | staging, production | DLT + auth | Mixed |
| `SES_*` / `AWS_*` | Email | When email enabled | staging, production | Verified identity | Mixed |
| `EXOTEL_*` / `VOICE_*` | Voice | Voice proofs | staging, production | `VOICE_LIVE_AUTHORIZED=false` until authorized | Mixed |
| `RAZORPAY_*` | Payments | Optional | staging, production | `RAZORPAY_MODE=test` on staging | Mixed |
| `OBJECT_STORAGE_*` / `S3_*` | Attachments | Multi-instance | staging, production | Prefer S3 on shared staging | Mixed |
| `REDIS_URL` | Redis | **Not used** | — | App does not require Redis | Secret if set |

## Startup validation

- `src/instrumentation.ts` → `assertCommunicationsProductionReady()` fail-closes when production-like + unsafe config.
- Does **not** silently force mock mode on staging/production hosts.
- Local/dev may use mock; staging host with `COMMUNICATIONS_PROVIDER_MODE=live` must supply channel secrets before enabling channels.

## Template file

Copy keys from [`.env.staging.example`](../../.env.staging.example) into the secret manager only.
