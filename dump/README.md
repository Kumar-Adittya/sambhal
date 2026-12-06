# Empty-DB bootstrap dump

Loads **super admin** + **Demo Realty pilot** (with sample listings, leads, brands, WhatsApp shell, inbox) when the database has **zero accounts**.

## Required environment variables

Pilot credentials are **never hardcoded** in the repo.

| Purpose | Env var | Notes |
|---------|---------|--------|
| Admin email | `BOOTSTRAP_ADMIN_EMAIL` | Optional; defaults to `admin@sambhalhub.in` |
| Admin password | `BOOTSTRAP_ADMIN_PASSWORD` | **Required** (≥8 chars) |
| Pilot email | `BOOTSTRAP_PILOT_EMAIL` or `PILOT_EMAIL` | **Required** |
| Pilot password | `BOOTSTRAP_PILOT_PASSWORD` or `PILOT_PASSWORD` | **Required** (≥8 chars) |

Dump load fails closed if any required secret is missing.

## When it runs

1. First request after migrate via `ensureSeeded()` (empty `accounts` table)
2. CLI: `npm run dump:load` (after `npm run migrate`)

It is **idempotent**: if any account already exists, the dump does nothing.

Call Campaign mock data (`[Demo] Agent follow-up queue`, scripts, recipients, mock calls)
is seeded for `is_demo` tenants via `ensureVoiceDemoForDemoAccounts()` on every
`ensureSeeded()` cold start (also no-op when already present).

Set `SHOW_BOOTSTRAP_LOGINS=1` only if you want `/login` to remind operators to use env-configured accounts (never prints passwords).

## Reset pilot only

```bash
ALLOW_DEMO_SEED=1 DEMO_PILOT_SETUP_SECRET=… \
  BOOTSTRAP_PILOT_EMAIL=… BOOTSTRAP_PILOT_PASSWORD=… \
  npm run demo:pilot:reset
```
