# Empty-DB bootstrap dump

Loads **super admin** + **Demo Realty pilot** (with sample listings, leads, brands, WhatsApp shell, inbox) when the database has **zero accounts**.

## When it runs

1. First request after migrate via `ensureSeeded()` (empty `accounts` table)
2. CLI: `npm run dump:load` (after `npm run migrate`)

It is **idempotent**: if any account already exists, the dump does nothing.

## Default logins

| Role | Email | Password | Override env |
|------|-------|----------|--------------|
| Super admin | `admin@sambhalhub.in` | `admin1234` | `BOOTSTRAP_ADMIN_PASSWORD` |
| Pilot dealer | `pilot@demo-realty.example` | `DemoPilot1234!` | `BOOTSTRAP_PILOT_PASSWORD` |

Change passwords via env before any shared or public host. Set `SHOW_BOOTSTRAP_LOGINS=1` to print hint cards on `/login`.

## Reset pilot only

```bash
ALLOW_DEMO_SEED=1 DEMO_PILOT_SETUP_SECRET=… npm run demo:pilot:reset
```

Or delete all rows / drop the database and re-run migrate + `dump:load`.
