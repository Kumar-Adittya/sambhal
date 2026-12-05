# Migration 022 — apply and recovery

File: `migrations/022_communications_production_hardening.sql`

## What it does (additive)

| Change | Risk |
|---|---|
| `campaign_messages.delivery_state`, `billing_state` | Additive columns + backfill |
| `provider_pricing` lifecycle columns (`status`, vendor cost, verification metadata) | Additive; existing rows set to `draft` |
| `communication_wallet_payments` | New table |
| `whatsapp_oauth_states` | New table |
| Unique indexes on Razorpay order/payment ids | New partial unique indexes |

Safe to re-run: uses `IF NOT EXISTS` / null-guarded updates.

## Staging / production apply

1. Take a verified DB backup (snapshot or `pg_dump`) before apply on shared staging/prod.
2. Apply in a maintenance window if the table is large (backfill updates `campaign_messages`).
3. Confirm columns/tables exist:

```sql
select column_name from information_schema.columns
 where table_name = 'campaign_messages'
   and column_name in ('delivery_state', 'billing_state');

select to_regclass('public.communication_wallet_payments');
select to_regclass('public.whatsapp_oauth_states');
```

4. Do **not** mark Live Provider Verified solely because migration applied.

## Rollback / recovery strategy

There is **no automatic down migration**. Prefer restore-from-backup for full rollback.

### Soft rollback (keep schema, disable traffic)

1. Set `COMMUNICATIONS_ENABLED_CHANNELS` to an empty or subset list (runtime kill switch).
2. Pause/cancel in-flight campaigns.
3. Keep `COMMUNICATIONS_PROVIDER_MODE` off live if providers misbehave.
4. Leave columns in place — application remains backward compatible (defaults exist).

### Hard rollback (schema) — only if app is also reverted

Run only after confirming no production code depends on the new objects:

```sql
-- Drop new objects first
drop table if exists whatsapp_oauth_states;
drop table if exists communication_wallet_payments;

-- Optional: drop added pricing columns (data loss for verification metadata)
alter table provider_pricing drop column if exists status;
alter table provider_pricing drop column if exists vendor_cost_paise;
alter table provider_pricing drop column if exists verified_at;
alter table provider_pricing drop column if exists verified_by;
alter table provider_pricing drop column if exists verification_source;
alter table provider_pricing drop column if exists effective_to;

-- Optional: drop message state columns
alter table campaign_messages drop column if exists delivery_state;
alter table campaign_messages drop column if exists billing_state;
```

### Preferred recovery after a bad deploy

1. Restore the pre-migration snapshot / PITR.
2. Redeploy the previous application revision.
3. Re-apply 022 only after root cause is fixed.

## Evidence to record

- Backup id / snapshot name  
- Apply timestamp (UTC)  
- Verification query output (column/table presence)  
- Soft-rollback drill: kill switch deferred `channel_disabled` observed in logs/tests  
