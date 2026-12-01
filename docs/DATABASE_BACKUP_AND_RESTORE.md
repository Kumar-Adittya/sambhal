# Database backup and restore

Practical PostgreSQL disaster-recovery guide for Sambhal. This document does **not** claim that automated production backups are already configured on a hosted provider.

## Strategy

Use PostgreSQL-supported logical backups (`pg_dump` / `pg_dumpall`) as the baseline for any self-managed Postgres. Prefer the host’s managed backup + PITR (Neon, RDS, Cloud SQL, Supabase, etc.) when available, and keep an independent encrypted `pg_dump` copy off-platform.

| Environment | Recommended approach |
|---|---|
| Local / staging | Nightly `pg_dump -Fc` to disk + restore drill |
| Single VM Postgres | `pg_dump` cron + WAL archiving if RPO < 24h |
| Managed Postgres | Provider automated backups + PITR + periodic `pg_dump` export |

## Scheduled backups (recommended)

```bash
# Example nightly logical backup (custom format, compressed)
export PGPASSWORD=...   # from secret store — never commit
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
pg_dump -h "$PGHOST" -U "$PGUSER" -d sambhal -Fc -f "/var/backups/sambhal/sambhal-$STAMP.dump"
```

Suggested schedule:

- Full logical dump: daily (off-peak)
- Keep weekly “golden” dumps for 4–8 weeks
- Before every production migrate: take an on-demand dump

## Retention

| Class | Retention |
|---|---|
| Daily | 14 days |
| Weekly | 8 weeks |
| Pre-migrate | 30 days |
| Incident forensics | As required by legal hold |

Document RPO/RTO targets with ops (suggested starting point: RPO ≤ 24h for logical-only; RPO minutes with PITR).

## Encrypted storage

- Encrypt dumps at rest (provider KMS, `age`/`gpg`, or volume encryption).
- Store copies in a second region or account.
- Restrict IAM: backup writer role ≠ application runtime role.
- Never store dumps next to the app’s `.env` with DB credentials in plaintext git.

Example:

```bash
age -r "$BACKUP_AGE_RECIPIENT" -o "sambhal-$STAMP.dump.age" "sambhal-$STAMP.dump"
shasum -a 256 "sambhal-$STAMP.dump" > "sambhal-$STAMP.dump.sha256"
```

## Integrity verification

1. Checksum dump at write time (`sha256sum`).
2. Periodically `pg_restore --list` the archive (does not apply data).
3. Quarterly restore into a disposable database and run `npm run migrate` / smoke queries.
4. Confirm `schema_migrations` contains expected rows (column `name`, through `015`+).

## Restore procedure (destructive — never against production casually)

```bash
# 1. Create empty target DB (DISPOSABLE only)
createdb sambhal_restore_drill

# 2. Restore custom-format dump
pg_restore -d sambhal_restore_drill --clean --if-exists --no-owner "sambhal-YYYYMMDD.dump"

# 3. Point a local app at the drill DB and verify login + tenant isolation
DATABASE_URL=postgresql://…/sambhal_restore_drill npm run migrate   # should be no-op if dump is current
DATABASE_URL=… npx tsx scripts/verify-phase9-api.ts               # against a local server
```

Forward-only migrations: if the dump is behind code, run `npm run migrate` after restore. If code must roll back, restore an older dump; do not invent down-migrations in production under pressure.

## Point-in-time recovery (PITR)

Logical dumps alone cannot restore to an arbitrary second. For PITR you need:

- Continuous WAL archiving (`archive_mode=on`) **or**
- Managed provider PITR windows

Document the provider’s restore UI / CLI and test a PITR restore into a fork at least annually.

## Recovery testing checklist

- [ ] Take `pg_dump -Fc` of a non-production DB
- [ ] Verify checksum
- [ ] Restore into a new database name
- [ ] Confirm table counts for `accounts`, `leads`, `listings`, `auth_sessions`
- [ ] Confirm `schema_migrations` includes Phase 9 / 9B migrations
- [ ] Log in as two dealers; confirm isolation
- [ ] Record drill date, operator, RTO observed

## Local verification performed in Phase 9B

Local Postgres `sambhal` dump → restore into `sambhal_restore_drill` → SHA-256 → row-count smoke → drop drill DB completed successfully in the Phase 9B hardening pass (`pg_dump -Fc`, accounts/leads readable after restore). That verifies tooling only — it does **not** configure hosted automated backups.

```sql
select name from schema_migrations order by name;
```

## Explicit non-claims

- Automated production backups are **not** asserted by this repository alone.
- PGlite demo data is **not** a backup target.
- Do not run `--clean` restores against the live production database.
