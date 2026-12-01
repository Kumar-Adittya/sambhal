# Portal Integration Guide

## Partner onboarding requirements

1. Obtain written partner / channel-partner access for the target portal.
2. Collect official API or feed documentation from the partner (not reverse-engineered).
3. Issue credentials (API key, client id/secret, feed user/pass, account id, webhook secret).
4. Complete Sambhal **Portal onboarding** wizard: `/portal/integrations/onboarding`.
5. Store credentials (encrypted). Run connection test.
6. Configure webhook URL or download XML/CSV feed for manual/authorized upload.
7. Run DEMO test enquiry. Activate as **Partially Connected** until live API verification.

Sambhal will **not** mark a portal **Connected** or production-ready without verified documentation and a successful authenticated partner API call.

## API documentation references

| Portal | Public marketing site | Official API docs in Sambhal |
|---|---|---|
| 99acres | https://www.99acres.com | **Not verified in-repo** |
| Housing.com | https://housing.com | **Not verified in-repo** |
| Magicbricks | https://www.magicbricks.com | **Not verified in-repo** |
| Justdial | https://www.justdial.com | **Not verified in-repo** |
| NoBroker | https://www.nobroker.in | **Not verified in-repo** |

When partner docs arrive, attach URLs into the capability registry `documentation_url` fields and re-verify.

## Required credentials

See `docs/PORTAL_CAPABILITY_MATRIX.md`. Fields are entered in the onboarding wizard and encrypted with `PORTAL_CREDENTIALS_KEY`.

## Environment variables

| Variable | Purpose |
|---|---|
| `PORTAL_CREDENTIALS_KEY` | AES key material for credential encryption (**required for production**) |
| `PORTAL_WEBHOOK_SECRET` | Shared secret / HMAC for inbound webhooks (**required for production**) |
| `N8N_WEBHOOK_SECRET` | Optional fallback / n8n |
| `DATABASE_URL` | Postgres for multi-instance production |

Copy from `.env.example`. Demo (`npm run dev` without `DATABASE_URL`) uses PGlite and a demo encryption fallback — **not for production**.

## Setup steps

```bash
npm install
# set PORTAL_CREDENTIALS_KEY + PORTAL_WEBHOOK_SECRET + DATABASE_URL
npm run db:setup   # or migrate + seed
npm run dev
```

1. Sign in as dealer admin.
2. Open **Portal onboarding**.
3. Select portal → review capabilities → enter credentials → verify → configure webhook/feed → test enquiry → activate.
4. Use **Distribution** for preview / authorized export / demo publish.
5. Monitor **Sync monitor** for jobs, tokens, dead-letter.

## Manual publishing fallback

1. Generate XML or CSV from onboarding or Distribution export.
2. Upload via the partner’s authorized tools.
3. When the partner confirms live listing, use Sambhal **confirm publication** (authorized) to set `published` — never invent that status from Demo Mode.

## Webhooks

```
POST /api/webhooks/portals/{99acres|housing|magicbricks|justdial|nobroker}
```

Headers: `x-sambhal-portal-secret` or HMAC `x-sambhal-signature`.  
Justdial webhook capability is unsupported — use `/api/portal/leads/ingest` with `channel=email|api`.

## Known limitations

- All live REST publish adapters are placeholders.
- Demo Mode never equals Connected.
- Cost/analytics features do not invent partner advertising spend.
- Multi-dealer RBAC inside one agency is still limited to `dealer_admin` / `super_admin`.
