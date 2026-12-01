# Performance baseline

Repeatable local/staging measurements for Sambhal Phase 9B. **Do not treat these numbers as certified production capacity.**

## How to run

```bash
# Server must already be running against a seeded DB
BASE_URL=http://127.0.0.1:3851 CONCURRENCY=5 ITERATIONS=20 \
  npx tsx scripts/perf-baseline.ts
```

Scenarios covered:

- Login / authentication  
- CRM lead listing (`/api/leads?limit=50`)  
- Inventory listing / search (`/api/listings?q=…`)  
- CSV history (entitlement-gated dealer API)  
- Public microsite HTML (`/site/{slug}`)  
- Public enquiry CTA (`/api/cta`)  
- Health probe  

Metrics printed per scenario: avg / p50 / p95 / max latency, error rate, rough throughput.

## Dataset expectations

Use the seeded demo tenants (`aura-estates`, `nestfind`) plus any larger fixture you load. For meaningful list/search timings, prefer ≥200 listings and ≥200 leads in the measured tenant. Default seed sizes are smaller — document the row counts alongside results.

```sql
select
  (select count(*) from listings where account_id = a.id) as listings,
  (select count(*) from leads where account_id = a.id) as leads
from accounts a where slug = 'aura-estates';
```

## Known bottlenecks addressed in Phase 9B

| Issue | Fix |
|---|---|
| Unbounded `getLeads` / `getListings` `SELECT *` | Default `limit` 200 (max 500) + `offset` |
| API list routes | Honor `limit` / `offset` query params |
| Stale background jobs holding rows | `reclaimStaleJobs` + `FOR UPDATE SKIP LOCKED` |

## N+1 / query hygiene checklist

When reviewing new CRM or inventory screens:

- Prefer one query with joins over per-row fetches in loops  
- Always filter by `account_id`  
- Paginate portal tables that can grow (leads, listings, sync logs)  
- Avoid loading full CSV import payloads on history pages  

## Recording results

Paste JSON lines from `perf-baseline.ts` into the ops note for the environment under test. Include:

- Commit SHA  
- `CONCURRENCY` / `ITERATIONS`  
- Approximate lead/listing counts  
- Host type (local VM vs staging)  

If p95 for authenticated list APIs exceeds ~1s on a warm local Postgres with modest data, investigate EXPLAIN for the listing/lead queries before scaling concurrency.

## Sample local run (illustrative only)

Environment: local Next.js + Postgres seed, `CONCURRENCY=3`, `ITERATIONS=8`, warm process.

| Scenario | p50 ms | p95 ms | error rate |
|---|---:|---:|---:|
| login | ~102 | ~112 | 0 |
| dealer_leads_list | ~20 | ~21 | 0 |
| dealer_listings_search | ~21 | ~25 | 0 |
| csv history | ~18 | ~31 | 0 |
| public microsite | ~201 | ~1190 | 0 |
| public CTA | ~20 | ~134 | 0 |
| health | ~14 | ~18 | 0 |

Microsite p95 includes first-compile / RSC cost on a cold-ish route; re-run after warm-up when comparing.

## Explicit non-claims

- No production RPS / concurrent-dealer capacity is asserted here.  
- Memory/CPU samples require host metrics (not invented in this doc).  
- CDN / edge cache effects are out of scope for this script.
