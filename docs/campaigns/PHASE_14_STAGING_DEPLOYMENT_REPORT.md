# Phase 14 – Merge and staging deployment readiness

Date: 2026-12-05  
Source: `feature/communication` @ approved tip `d059a0c`  
Target: `main`  
**Final verdict: PASS WITH BLOCKERS**

---

## Step 1 – Final merge verification

| Check | Result |
|---|---|
| `feature/communication` contains `d059a0c` | **PASS** — tip was `d059a0c077cedfcd1a56336d0d88fd9549c5f9db` |
| Phase 13 report present | **PASS** — `docs/campaigns/PHASE_13_MERGE_READINESS_REPORT.md` |
| Diff vs latest `main` (`2e6b15b`) | **PASS** — 134 files, +12058/−600; communications + automation only; no unrelated overwrite |
| Merge conflicts | **PASS** — clean merge (`ort`) |
| Committed secrets / generated junk | **PASS** — no `.env` secrets; only `.env.example` / `.env.staging.example`; no private keys detected in diff |
| CI / required checks | **PARTIAL** — `gh` CLI unavailable in agent host; public GitHub API blocked (403). Local regression from Phase 13: communications 41/41, billing 23/23, `tsc`, `build` PASS |

---

## Step 2 – Merge

| Item | Value |
|---|---|
| Strategy | Non-fast-forward merge (`--no-ff`) |
| Merge commit | **`23cb21f3f8fbcca9ed30074b92e5a514fa07f23c`** |
| Message | `Merge branch 'feature/communication' into main` |
| Force-push | **No** |
| Remote | Pushed `origin/main` (`2e6b15b..23cb21f`) |

---

## Step 3 – Staging deployment preparation (documented)

Required staging configuration (from [`.env.staging.example`](../../.env.staging.example) + [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md)):

| Item | Status in this environment |
|---|---|
| HTTPS staging URL | **MISSING** — not provided / not discoverable |
| Dedicated staging PostgreSQL | **MISSING** — no `DATABASE_URL` for staging |
| Secret manager (Vercel/Doppler/etc.) | **MISSING** — no CLI/SSO access |
| Admin + internal pilot dealer accounts | **NOT CREATED** on staging (demo bootstrap gated; needs `ALLOW_DEMO_SEED` + secret only if intentional) |
| Backup / restore procedure | **Documented** below — **not executed** (no DB) |
| Deploy / rollback procedure | **Documented** below — **not executed** (no host) |

### Safe first-boot env (do not enable channels)

```bash
NODE_ENV=production
COMMUNICATIONS_PROVIDER_MODE=live
COMMUNICATIONS_ENABLED_CHANNELS=none
COMMUNICATIONS_WALLET_TOPUP_ENABLED=0
COMM_STAGING_MAX_BATCH=1
# Also set COMM_STAGING_ALLOWLIST_* before enabling any channel
# ALLOW_DEMO_SEED must remain unset/0 on staging unless ops explicitly opts in
```

Configure all provider secrets **only** in the secret manager. Never commit or log them.

---

## Step 4 – Database migration

| Action | Result |
|---|---|
| Backup staging PostgreSQL | **BLOCKED** — no staging DB access |
| Apply migrations including **023** | **BLOCKED** — not run against any remote DB |
| Verify migration status / integrity | **BLOCKED** |
| Production migrations | **Not attempted** (forbidden) |

**Owner commands** (when staging DB exists):

```bash
# Backup first
pg_dump "$DATABASE_URL" -Fc -f "sambhal_staging_$(date -u +%Y%m%dT%H%M%SZ).dump"

# Prefer Prisma path if that is how staging is provisioned
npx prisma migrate deploy

# Or legacy SQL runner used by build when DATABASE_URL is set
node scripts/migrate.mjs

# Confirm 023 present (table index)
psql "$DATABASE_URL" -c "\d+ automation_jobs"
# Expect unique index automation_jobs_dedupe_uidx on (account_id, dedupe_key)
```

Never point these at production.

---

## Step 5 – Safe environment configuration

Intended staging values verified against code defaults / examples:

| Variable | Required value | Verified on live staging host? |
|---|---|---|
| `NODE_ENV` | `production` | **NO** (host missing) |
| `COMMUNICATIONS_PROVIDER_MODE` | `live` | **NO** |
| `COMMUNICATIONS_ENABLED_CHANNELS` | `none` | **NO** |
| `COMMUNICATIONS_WALLET_TOPUP_ENABLED` | `0` | **NO** (code default remains off) |
| `COMM_STAGING_MAX_BATCH` | `1` | **NO** |

Code-level safety still holds after merge: empty channels fail closed on live hosts; empty allowlists fail closed on live hosts; wallet top-up default off; demo seed blocked without `ALLOW_DEMO_SEED=1`.

---

## Step 6 – Staging smoke tests

| Area | Result |
|---|---|
| Auth / roles | **BLOCKED** — no staging URL |
| Tenant isolation | **BLOCKED** on staging; covered by local unit/integration tests |
| Lead / property workflows | **BLOCKED** on staging |
| Microsite | **BLOCKED** on staging |
| Campaign management | **BLOCKED** on staging |
| Automation planning / journey preview | **BLOCKED** on staging; local planner + preview tests PASS |
| Consent / suppression | **BLOCKED** on staging; local gates PASS |
| Wallet / subscription billing | **BLOCKED** on staging; local suites PASS |
| Webhooks / dispatch safety | **BLOCKED** on staging; channels=`none` intended |

**No real messages sent.** No fabricated staging smoke evidence.

Local preflight only: `npm run verify:communications-staging` (credentials incomplete; no sends).

---

## Step 7 – Rollback procedure (ready for owner)

1. **App rollback:** redeploy previous `main` SHA `2e6b15bd57126930e211a9dc85cbcd4b077dd0db` on the staging host.  
2. **DB rollback:** restore from the `pg_dump` taken before migrations; do **not** invent partial reverse DDL for 021–023 without a tested rollback script. Migration 022 has [`MIGRATION_022_ROLLBACK.md`](./MIGRATION_022_ROLLBACK.md); 023 only changes a unique index — restore from backup if needed.  
3. **Git:** revert merge commit `23cb21f` on a follow-up PR if code rollback is required (no force-push to rewrite shared history).

---

## Remaining provider dependencies

- Staging HTTPS host + Postgres + secret store  
- MSG91 (DLT + keys) before SMS channel enable  
- SES verified identity before email channel enable  
- Meta WABA / signatures before WhatsApp channel enable  
- Razorpay **test** keys for SaaS checkout on staging (wallet top-up stays deferred)  
- Authorized allowlist identities before any channel leaves `none`

---

## Verdict

**PASS WITH BLOCKERS**

- **PASS:** Controlled merge of `feature/communication` (`d059a0c`) into `main` as **`23cb21f`**, pushed to `origin/main`, without force-push, without production deploy, without enabling live channels or sending customer messages.  
- **BLOCKERS:** Staging host, database, secret manager, migration apply, and staging smoke tests could not be executed — infrastructure unavailable in this environment. Owner must complete [`STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md`](./STAGING_INFRASTRUCTURE_OWNER_HANDOFF.md) before claiming staging deployment verified.
