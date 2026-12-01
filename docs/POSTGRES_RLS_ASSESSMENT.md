# PostgreSQL Row-Level Security assessment (Phase 9C)

## Verdict

**Not implemented in Phase 9C.** Enabling RLS now would be unsafe for this codebase without a larger connection-context redesign. Tenant isolation remains **application-enforced** via `account_id` predicates (verified by HTTP isolation tests). This document is the concrete future plan.

## Existing `account_id` access patterns

- Dealer admins: `getCurrentAccount()` locks to `user.account_id`
- Queries in `src/lib/queries.ts` and route handlers consistently filter `where account_id = $1`
- Public microsite resolves tenant by **slug**, then scopes queries
- Webhooks resolve tenant via verified headers / listing maps — not raw body `account_id` (hardened in 9B)
- Super Admin may switch demo tenant via `sambhal_account_slug` cookie

## Prisma / SQL access layer

- Primary runtime path: `src/lib/db.ts` → `pg.Pool` when `DATABASE_URL` is set, else **PGlite**
- `sql()` / `sqlOne()` borrow pooled connections **without** setting a per-request GUC
- `withTransaction()` holds one client for the transaction duration only
- Prisma Client exists for migrate/seed paths; day-to-day portal APIs use the SQL helpers

## Connection pooling implications

RLS typically uses `SET LOCAL app.current_account_id = '…'` (or `SET ROLE`) **on the same connection** as subsequent queries. With a shared pool:

1. Every request must acquire a client, set GUC, run queries, then reset/release
2. Forgetting reset leaks tenant context onto the next borrower (critical cross-tenant bug)
3. Background workers that iterate many accounts cannot use a single session GUC without switching per job

Until `sql()` is rewritten to thread tenant context (or use transaction-scoped clients always), RLS is **not** a drop-in.

## Tenant context propagation gaps

| Surface | Today | RLS need |
|---|---|---|
| API route handlers | Explicit `account.id` args | `SET LOCAL` before queries |
| Server Components / layouts | Same | Same |
| Portal publish / webhook / automation workers | Process jobs across tenants | Per-job `SET LOCAL` or `BYPASSRLS` role |
| Super Admin global lists | Cross-tenant SELECTs | `BYPASSRLS` / security definer |
| Migrate / seed scripts | DDL + multi-tenant inserts | Owner role bypass |

## PGlite compatibility

Local demo uses PGlite (`env -u DATABASE_URL`). RLS support in PGlite is not certified for Sambhal’s CI/demo path. Enabling Postgres-only RLS while keeping PGlite would require:

- Feature flag: RLS only when `DATABASE_URL` points at real Postgres
- Dual test matrices
- Risk of “passes on PGlite, fails in prod” or the reverse

**Phase 9C rule:** do not break PGlite demo mode.

## Migration / rollback strategy (future)

1. Add migration `NNN_rls_foundation.sql` creating roles: `sambhal_app` (no bypass), `sambhal_worker` / owner (bypass)
2. `ALTER TABLE … ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` on tenant tables **only after** app sets GUC
3. Policies: `account_id = NULLIF(current_setting('app.current_account_id', true), '')::uuid`
4. Ship behind `RLS_ENABLED=true`; default off for one release
5. Rollback: `ALTER TABLE … DISABLE ROW LEVEL SECURITY` (policies remain inert) + revert app SET LOCAL

## Recommended future implementation plan

1. Refactor `src/lib/db.ts` to `withTenant(accountId, fn)` that `SET LOCAL` inside `withTransaction`
2. Migrate hot paths (leads, listings, billing) to `withTenant`
3. Worker role uses `BYPASSRLS` but continues application filters
4. Enable RLS on Postgres staging; keep PGlite without FORCE RLS
5. Add cross-tenant negative tests that open a raw pool client **without** GUC and assert zero rows

## Cross-tenant evidence without RLS

- `scripts/verify-phase9-api.ts` — request isolation, entitlement isolation
- `scripts/verify-phase9b-security.ts` — listing ID cross-tenant 404, admin 403
- Application filters remain the source of truth until the plan above lands

## Explicit non-claims

- Do **not** claim database-enforced isolation today
- Do **not** enable FORCE RLS without the connection-context refactor
