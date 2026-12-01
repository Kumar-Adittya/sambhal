# Production monitoring and logging

## What ships in-app (Phase 9B)

| Capability | Location | Notes |
|---|---|---|
| Structured JSON logs | `src/lib/observability/logger.ts` | Scrubs passwords/tokens; masks mobile/email |
| Request / correlation IDs | `src/middleware.ts` → `x-request-id` | Propagated on API + portal routes |
| Health / DB probe | `GET /api/health` | `?deep=1` adds job-queue snapshot |
| Auth failure logs | `/api/auth/login` | `auth.login_failed` / `auth.login_ok` (PII masked) |
| Rate-limit blocks | `enforceRateLimit` | `rate_limit.blocked` |
| Job reclaim / failures | `src/lib/jobs/recovery.ts` | `jobs.stale_reclaim` |
| Subscription / entitlement | Existing billing audit tables + admin APIs | Prefer DB audit over chatty logs |
| Public API errors | Prefer `publicError` / JSON `{ error }` | No stack traces to clients |

## Log fields (convention)

```json
{
  "ts": "2026-04-01T12:00:00.000Z",
  "level": "info",
  "msg": "auth.login_ok",
  "user_id": "…",
  "role": "dealer_admin",
  "request_id": "…"
}
```

Never log: raw passwords, session tokens, `PORTAL_WEBHOOK_SECRET`, portal credentials ciphertext plaintext, Razorpay secrets, full enquiry free-text when avoidable.

## Health checks

- Liveness: `GET /api/health` → `200` `{ status: "ok", db: "ok" }`
- Deep: `GET /api/health?deep=1` includes queue status aggregates
- Uptime monitors should alert on non-200 or `db != ok`

## Rate limiting limitations (in-memory)

Counters live in process memory (`src/lib/security/rate-limit.ts`).

- Multi-instance / serverless: each instance has its own counters → effective limit ≈ N × configured limit.
- Process restart clears counters.
- Mitigation without Redis: put a WAF / CDN rate limit in front (Cloudflare, Vercel Firewall, nginx `limit_req`), or introduce a shared store later if abuse evidence requires it.
- Set `TRUST_PROXY=true` (or deploy on Vercel/Fly) before trusting `X-Forwarded-For`.

Configurable via env, e.g. `RATE_LIMIT_LOGIN_LIMIT`, `RATE_LIMIT_LOGIN_WINDOW_MS`.

## External services still requiring manual configuration

These are **not** wired by application code alone:

| Service | Purpose | Credentials / setup |
|---|---|---|
| Error tracking (Sentry / equivalent) | Exception aggregation | DSN + release tagging |
| Log drain | Central search | Platform log drain / OpenTelemetry exporter |
| Uptime (Better Stack, Pingdom, …) | `/api/health` probes | URL + alert channel |
| WAF / edge rate limits | Distributed abuse | Provider dashboard |
| WhatsApp / Meta | Integration failure visibility | App tokens + provider dashboards |
| Postgres provider metrics | Connections, CPU, storage | Neon/RDS/etc. console |
| On-call / Pager | Human response | Team rotation |

Document the chosen tools in the ops runbook when production is stood up. Do not invent “monitoring green” status without those credentials and probes.

## Suggested alerts

1. `/api/health` failing for > 2 minutes  
2. Spike in `auth.login_failed`  
3. Spike in `rate_limit.blocked` on webhooks  
4. Growth in `portal_*_jobs` / `automation_jobs` `failed` or stuck `processing`  
5. Database connection errors in host metrics  

## WhatsApp / webhook / entitlement signals

- Portal webhook auth failures → HTTP 401 + provider retries (watch 4xx rate)
- Background job failures → `last_error` columns + `jobs.stale_reclaim`
- Entitlement denials → HTTP 402 with structured gate payload (already used by CSV/Ads/Bot)
- Subscription lifecycle → `subscription_audit` / admin APIs (source of truth)
