-- Phase 9E: Meta OAuth & multi-asset connection foundation
-- Extends meta_ad_connections; does not remove demo lead ingest.

alter table meta_ad_connections
  drop constraint if exists meta_ad_connections_connection_status_check;

alter table meta_ad_connections
  add constraint meta_ad_connections_connection_status_check
  check (connection_status in (
    'not_connected',
    'pending',
    'connected',
    'permission_required',
    'expired',
    'error',
    'disconnected'
  ));

alter table meta_ad_connections
  add column if not exists oauth_user_id text,
  add column if not exists granted_scopes jsonb not null default '[]'::jsonb,
  add column if not exists page_access_token_encrypted text,
  add column if not exists webhook_status text not null default 'not_subscribed',
  add column if not exists webhook_subscribed_fields text,
  add column if not exists webhook_last_error text,
  add column if not exists last_synced_at timestamptz,
  add column if not exists token_type text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'meta_ad_connections_webhook_status_check'
  ) then
    alter table meta_ad_connections
      add constraint meta_ad_connections_webhook_status_check
      check (webhook_status in (
        'not_subscribed','pending','subscribed','error','unsubscribed'
      ));
  end if;
end $$;

create table if not exists meta_oauth_states (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  actor_user_id uuid,
  state text not null,
  redirect_path text not null default '/portal/ads',
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (state)
);
create index if not exists meta_oauth_states_account_idx
  on meta_oauth_states(account_id, created_at desc);
create index if not exists meta_oauth_states_expires_idx
  on meta_oauth_states(expires_at);

create table if not exists meta_ad_assets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  connection_id uuid not null references meta_ad_connections(id) on delete cascade,
  asset_type text not null
    check (asset_type in ('business','page','ad_account','instagram','lead_form')),
  external_id text not null,
  name text,
  parent_external_id text,
  metadata jsonb not null default '{}'::jsonb,
  selected boolean not null default false,
  access_token_encrypted text,
  webhook_status text not null default 'not_subscribed'
    check (webhook_status in (
      'not_subscribed','pending','subscribed','error','unsubscribed'
    )),
  webhook_error text,
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, asset_type, external_id)
);
create index if not exists meta_ad_assets_account_idx
  on meta_ad_assets(account_id, asset_type, selected);
create index if not exists meta_ad_assets_page_lookup_idx
  on meta_ad_assets(external_id)
  where asset_type = 'page' and selected = true;

create table if not exists meta_integration_audit_logs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  actor_user_id uuid,
  action text not null,
  entity_type text,
  entity_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists meta_integration_audit_logs_account_idx
  on meta_integration_audit_logs(account_id, created_at desc);
