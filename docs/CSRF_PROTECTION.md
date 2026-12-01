# CSRF protection (Phase 9C)

## Chosen approach

**Origin / Referer allowlist** for cookie-authenticated mutating API requests (`POST` / `PUT` / `PATCH` / `DELETE`), implemented in `src/middleware.ts` via `src/lib/security/csrf.ts`.

Complementary controls already in place:

- Session cookie `sambhal_session` is `httpOnly` + `sameSite=lax` (+ `secure` in production)
- Public enquiry / CTA resolve tenant by **slug**, not client `account_id`
- Webhooks use independent shared-secret / HMAC verification

## Why Origin checks (not only synchronizer tokens)

Sambhal’s portal is same-origin Next.js (RSC + `fetch` to `/api/*`). Browsers send `Origin` on cross-site and same-site non-GET fetches. An allowlist against `Host` / `APP_ORIGIN` / `CSRF_ALLOWED_ORIGINS` blocks cross-site form posts that would otherwise ride `SameSite=Lax` edge cases or subdomain confusion.

Optional bypass for intentional clients: header `X-Requested-With: sambhal` (custom header forces a CORS preflight for cross-origin attackers).

## Exemptions

| Path | Reason |
|---|---|
| `/api/webhooks/*`, `/api/billing/webhook` | Signature / provider auth |
| `/api/auth/login`, `/api/auth/password-reset`, `/api/register` | Pre-session auth |
| `/api/cta`, `/api/leads` (POST) | Public microsite enquiry |
| `/api/portal/leads/ingest` | Dual auth (session **or** shared secret) |
| `/api/health` | Probe |

## Development tooling

In non-production, mutating requests that already carry a `sambhal_session` cookie are allowed without `Origin` so local `tsx` verify scripts keep working. Production requires `Origin`/`Referer` (or `X-Requested-With: sambhal`).

## Configuration

```bash
APP_ORIGIN=https://app.example.com
# or comma-separated:
CSRF_ALLOWED_ORIGINS=https://app.example.com,https://admin.example.com
```

## Residual risk

- Synchronizer CSRF tokens are **not** issued yet (acceptable for same-origin app; revisit if a separate SPA origin is introduced).
- Subdomain takeover of an allowlisted host remains an org/DNS concern.
