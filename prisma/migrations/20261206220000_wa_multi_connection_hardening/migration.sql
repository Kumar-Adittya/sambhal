-- Mirror of migrations/033_wa_multi_connection_hardening.sql
-- Phase 4.1: Multi-connection consistency hardening.
-- - Tenant-bound OAuth connection_id (composite FK)
-- - Repair orphan phone/credential backfill from wa_credentials
-- Additive / idempotent. Does not drop legacy 1:1 uniqueness.
-- Webhook ledger (wa_webhook_events) remains unwired until Phase 9 — see tracker.

-- ---------------------------------------------------------------------------
-- OAuth state: bind connection_id to the same account as the state row
-- ---------------------------------------------------------------------------
alter table whatsapp_oauth_states
  drop constraint if exists whatsapp_oauth_states_connection_id_fkey;

-- Clear any cross-tenant orphans before enforcing composite FK (should be none).
update whatsapp_oauth_states s
set connection_id = null
where s.connection_id is not null
  and not exists (
    select 1 from wa_connections c
    where c.id = s.connection_id and c.account_id = s.account_id
  );

-- Idempotent: safe if constraint already exists (re-run / repair).
-- Scope by conrelid so a same-named constraint on another table cannot skip this FK.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'whatsapp_oauth_states_connection_account_fkey'
      and conrelid = 'whatsapp_oauth_states'::regclass
  ) then
    alter table whatsapp_oauth_states
      add constraint whatsapp_oauth_states_connection_account_fkey
      foreign key (connection_id, account_id)
      references wa_connections (id, account_id)
      on delete cascade;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Repair: phones from wa_credentials when account_wa phone missing / orphan path
-- ---------------------------------------------------------------------------
insert into wa_phone_numbers (
  account_id, connection_id, phone_number_id, display_number,
  is_default, live_routing, status, created_at, updated_at
)
select
  c.account_id,
  c.id,
  wc.phone_number_id,
  aw.display_number,
  true,
  (coalesce(aw.mode, c.mode, 'demo') = 'live'
    and wc.phone_number_id is not null
    and length(trim(wc.phone_number_id)) > 0),
  case
    when coalesce(aw.connection_status, c.connection_status) = 'connected' then 'active'
    when coalesce(aw.connection_status, c.connection_status) = 'error' then 'error'
    when coalesce(aw.connection_status, c.connection_status) = 'disconnected' then 'disconnected'
    else 'pending'
  end,
  now(),
  now()
from wa_connections c
join wa_credentials wc on wc.account_id = c.account_id
left join account_wa aw on aw.account_id = c.account_id
where c.is_default = true
  and wc.phone_number_id is not null
  and length(trim(wc.phone_number_id)) > 0
  and not exists (
    select 1 from wa_phone_numbers p
    where p.connection_id = c.id and p.phone_number_id = wc.phone_number_id
  );

-- Repair: credentials still missing for default connections
insert into wa_connection_credentials (
  connection_id, account_id,
  access_token_encrypted, token_hint,
  webhook_verify_token_encrypted, app_secret_encrypted,
  updated_at
)
select
  c.id,
  c.account_id,
  wc.access_token_encrypted,
  wc.token_hint,
  wc.webhook_verify_token_encrypted,
  wc.app_secret_encrypted,
  coalesce(wc.updated_at, now())
from wa_connections c
join wa_credentials wc on wc.account_id = c.account_id
where c.is_default = true
  and not exists (
    select 1 from wa_connection_credentials cc where cc.connection_id = c.id
  );
