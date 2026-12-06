# Security verification & observability prep

## Security checklist (local CODE_VERIFIED / review)

| Control | Status | Notes |
|---------|--------|-------|
| Tenant authorization on dealer APIs | CODE_VERIFIED | Session + account scoping patterns in portal APIs |
| No provider credentials in frontend | CODE_VERIFIED | Public WA status returns hints only |
| Encrypted credential storage | CODE_VERIFIED | `PORTAL_CREDENTIALS_KEY` / encrypted columns |
| Webhook signature fail-closed | CODE_VERIFIED | Production/live requires secrets; invalid sig → 401 |
| Rate limiting | PARTIAL | In-memory; multi-instance needs shared limiter later |
| CSRF / session | CODE_VERIFIED | CSRF allowlist + httpOnly session cookie |
| No unsafe debug endpoints | NOT_VERIFIED | Staging host scan still required |
| No production mock mode | CODE_VERIFIED | instrumentation rejects mock on prod-like |
| No unauthorized wallet credit | CODE_VERIFIED | Top-up flag default OFF; webhook signature required when on |
| Consent / DND | CODE_VERIFIED | Campaign consent gates; voice DND flags |
| Connection selection | CODE_VERIFIED | Gateway resolves tenant connection |
| Cross-tenant isolation | CODE_VERIFIED (tests) | Integration suites; staging dual-tenant still NOT_VERIFIED |
| Secret-safe logs | CODE_VERIFIED | `log*` scrubbers |

Critical/high code fixes during this milestone: none newly filed beyond prior local WA/campaign fixes already on `main`.

## Observability

| Item | Status | Action |
|------|--------|--------|
| `GET /api/health` | PRESENT | DB + `redis:not_used`; `?deep=1` queues + worker leases |
| DB health | PRESENT | `select 1` |
| Redis health | N/A | Not used |
| Worker health | PARTIAL | Lease snapshot via deep health |
| Webhook / campaign / wallet metrics | PARTIAL | Structured logs; no metrics backend wired |
| DLQ visibility | PARTIAL | `wa_webhook_events` + admin surfaces |
| Alerting | NOT_CONFIGURED | Recommend: health 503, 5xx rate, dispatch lease stuck, wallet mismatch |
| Incident runbook | PRESENT | Production monitoring + deployment runbooks |
| Backup/restore runbook | PRESENT | `docs/DATABASE_BACKUP_AND_RESTORE.md` |

Health responses must never include credentials (enforced by design).
