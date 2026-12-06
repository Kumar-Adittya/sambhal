# Call Campaign API

All portal routes require dealer session (`getApiDealerContext`). Admin routes require `super_admin`.

## Campaigns

| Method | Path | Notes |
|--------|------|-------|
| GET | `/api/voice/campaigns` | List |
| GET | `/api/voice/campaigns?id=` | Detail |
| GET | `/api/voice/campaigns?dashboard=1` | Dashboard counters |
| GET | `/api/voice/campaigns?scripts=1` | Scripts |
| POST | `/api/voice/campaigns` | `action`: create, update, audience, assign_agents, script, approve, status |

## Agent

| Method | Path | Notes |
|--------|------|-------|
| GET | `/api/voice/agent` | Claim / current |
| GET | `/api/voice/agent?history=1` | History |
| POST | `/api/voice/agent` | `action`: claim, skip, call, disposition |

## Analytics / settings

| Method | Path |
|--------|------|
| GET | `/api/voice/analytics` (`format=csv` supported) |
| GET/POST | `/api/voice/settings` |

## Webhooks / workers

| Method | Path | Auth |
|--------|------|------|
| POST | `/api/webhooks/voice/:provider` | Provider signature when secret configured |
| POST/GET | `/api/webhooks/voice-dispatch` | `VOICE_DISPATCH_SECRET` or `COMM_DISPATCH_SECRET` / `CRON_SECRET` |

## Admin

| Method | Path |
|--------|------|
| GET/POST | `/api/admin/voice` |
