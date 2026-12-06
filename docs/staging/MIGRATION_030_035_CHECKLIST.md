# Migration 030–035 staging execution checklist

**Canonical SQL:** `migrations/030` … `migrations/035`  
**Prisma mirrors:** `prisma/migrations/20261206180000_*` … `20261206240000_*`

## Local disposable validation (authorized now)

```bash
npm run validate:migrations
```

This uses **in-memory PGlite only**. It does not touch staging or production.

## Pre-flight (shared staging DB — requires explicit authorization)

1. [ ] Confirm target is **staging** database (not production).
2. [ ] Record current schema migration heads (`schema_migrations` + Prisma `_prisma_migrations`).
3. [ ] Take a verified backup (`docs/DATABASE_BACKUP_AND_RESTORE.md`).
4. [ ] Document restore command and RTO owner.
5. [ ] Freeze writes that depend on WA multi-connection / wallet pricing if needed.
6. [ ] Set `DATABASE_URL` / `DATABASE_URL_UNPOOLED` in staging secret store only.

## Execution (authorized operators only)

```bash
# Prefer unpooled URL for DDL
npm run migrate
# Optional mirror track when using Prisma deploy path:
# npx prisma migrate deploy
```

## Post-checks

| Check | Expected |
|-------|----------|
| `wa_platform_meta_config` | 1 row (id=1) |
| `wa_connections` / `wa_phone_numbers` / `wa_connection_credentials` | tables exist |
| `account_wa.suspended_by_admin` | column exists |
| `wa_webhook_events` | table exists |
| `account_provider_pricing` | table exists |
| `provider_pricing` WhatsApp utility/marketing/authentication | ≥3 draft seed rows |
| Idempotent re-run of 030–035 | no fatal errors |

## Rollback / recovery

- Prefer restore from pre-migration backup for DDL-heavy changes.
- Do **not** invent destructive DOWN migrations without an approved change request.
- See also: `docs/campaigns/MIGRATION_022_ROLLBACK.md` for historical pattern (not a substitute for 030–035 backup).

## Status vocabulary

| Status | Meaning |
|--------|---------|
| CODE_VERIFIED | SQL + Prisma mirrors present; local disposable validate PASS |
| STAGING_CONFIGURED | Secrets + backup ready |
| STAGING_VERIFIED | Authorized migrate applied + post-checks recorded |

Current milestone status for shared staging migrate: **NOT_AUTHORIZED**.
