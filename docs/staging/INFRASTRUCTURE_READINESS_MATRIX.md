# Staging infrastructure readiness matrix

**Generated:** 2026-12-06 (local preparation).  
**Authorization:** read-only audit + local docs/tooling. No staging deploy, no shared DB migrate, no provider console changes.

| Resource | Current status | Required configuration | Responsible action | Verification procedure |
|----------|----------------|------------------------|--------------------|------------------------|
| Dedicated HTTPS hostname | **NOT_CONFIGURED** in agent env | Staging Preview URL or custom host with valid TLS | DevOps: provision Vercel Preview/staging project or TLS-terminated host | `curl -fsS https://<host>/api/health` → `status=ok` |
| PostgreSQL | **NOT_CONFIGURED** (no staging `DATABASE_URL` available here) | Dedicated staging DB; backups enabled | DevOps: create DB + secret store entry | `psql $DATABASE_URL -c 'select 1'`; migrate checklist |
| Redis | **NOT_USED** | None — app uses Postgres `SKIP LOCKED` queues | N/A | Health reports `redis: not_used` |
| Background workers | **CODE_VERIFIED** (Vercel cron paths) | `COMM_DISPATCH_SECRET` / `CRON_SECRET`; Vercel Cron enabled | DevOps: set secrets; confirm cron hits | Manual `POST /api/webhooks/communications-dispatch` with secret; lease row updates |
| Env / secret management | **PARTIAL** (examples + docs; no staging store access) | Doppler/Vercel/AWS Secrets for staging project | DevOps: load `.env.staging.example` keys | `STAGING_STRICT=1 npm run validate:staging-env` on staging host |
| Secret manager | **NOT_CONFIGURED** in agent env | Staging project secrets isolated from production | DevOps | Secrets present; values never in git/logs |
| Database backups | **DOCS_PRESENT** / **NOT_VERIFIED** | Automated backups + restore drill | DevOps | Follow `docs/DATABASE_BACKUP_AND_RESTORE.md`; record restore drill |
| Application monitoring | **PARTIAL** (structured logs; no Sentry/OTel wired) | Host log drain + optional Sentry DSN | DevOps / Eng | Logs emit JSON; alerts on 5xx / health fail |
| Error tracking | **NOT_CONFIGURED** | Sentry (or equivalent) if required by ops | DevOps | Error event after test 500 |
| Webhook endpoint | **CODE_VERIFIED** | Public `https://<host>/api/webhooks/whatsapp` (+ msg91/ses/voice) | DevOps + Meta owner | Meta verify challenge + signed POST |
| Deploy / rollback | **PARTIAL** (Vercel/Railway config in repo) | Staging project + rollback procedure | DevOps | Deploy Preview; rollback previous deployment |

Related: [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](../campaigns/STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md), `railway.toml` (preserved), `vercel.json`.
