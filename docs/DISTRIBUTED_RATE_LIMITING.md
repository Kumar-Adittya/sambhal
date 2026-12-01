# Distributed rate limiting readiness (Phase 9C)

## Current implementation

In-process sliding window (`src/lib/security/rate-limit.ts`):

- Named policies (login, register, enquiry, CSV, dealer/admin, webhook, …)
- Configurable via `RATE_LIMIT_<NAME>_LIMIT` / `_WINDOW_MS`
- `TRUST_PROXY` / platform detection gates `X-Forwarded-For` trust
- Responses: HTTP **429** + `Retry-After`

Portal webhook helpers still call the same shared buckets (compat wrapper).

## Multi-instance implications

| Topology | Effective limit |
|---|---|
| Single Node process | Exact configured limit |
| N Node replicas (no shared store) | ≈ **N ×** configured limit |
| Serverless / rolling deploys | Counters reset on cold start |

Attackers can also spread across many IPs (distributed abuse). Per-account keys help for authenticated routes; login uses `IP + email`.

## Recommendation (no Redis required unless needed)

1. **Keep in-memory** for single-instance / small deployments — already safe and configurable.  
2. **Prefer edge / WAF rate limits** (Cloudflare, Vercel Firewall, nginx `limit_req`) for distributed IP abuse — no app Redis.  
3. Introduce a **shared store only when** evidence shows bypass (multi-instance abuse or compliance requirement).

If a shared backend is required later, preferred order:

1. Platform KV already in the hosting stack (e.g. Vercel KV / Upstash Redis) behind an interface  
2. Postgres advisory / table counters (higher latency; ok for login only)  
3. Dedicated Redis — only with ops ownership

Suggested interface (future, not shipped):

```ts
interface RateLimitStore {
  hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
}
```

Swap `Map` for `RateLimitStore` without changing route call sites.

## What Phase 9C does **not** do

- Does **not** add Redis or other infrastructure  
- Does **not** claim global exact limits under horizontal scale  

## Ops checklist

- [ ] Set `TRUST_PROXY=true` behind reverse proxies  
- [ ] Tune `RATE_LIMIT_*` for production traffic  
- [ ] Enable CDN/WAF rate rules for `/api/auth/login`, `/api/register`, `/api/leads`  
- [ ] Alert on spikes of `rate_limit.blocked` logs  
