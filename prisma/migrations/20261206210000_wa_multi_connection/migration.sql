-- Mirror of migrations/032_wa_multi_connection.sql
-- Phase 4: Additive multi-connection WhatsApp schema.
-- tenant → wa_connections → wa_phone_numbers + wa_connection_credentials
-- Does NOT drop account_wa.account_id UNIQUE or wa_credentials PK.
-- Readers stay on legacy tables until Phase 5 gateway cutover.

-- ---------------------------------------------------------------------------
-- wa_connections
-- ---------------------------------------------------------------------------
create table if not exists wa_connections (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  waba_id text,
  display_name text,
  connection_method text not null default 'manual'
    check (connection_method in ('manual', 'embedded_signup')),
  connection_status text not null default 'disconnected'
    check (connection_status in ('disconnected', 'pending', 'connected', 'error')),
  mode text not null default 'demo'
    check (mode in ('demo', 'live')),
  is_default boolean not null default false,
  suspended_by_admin boolean not null default false,
  suspended_at timestamptz,
  suspended_by uuid references portal_users(id) on delete set null,
  reauth_required_at timestamptz,
  last_wa_error text,
  token_expires_at timestamptz,
  last_connection_test_at timestamptz,
  last_connection_test_ok boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, account_id)
);

create unique index if not exists wa_connections_default_per_account_uidx
  on wa_connections (account_id)
  where is_default = true;

create index if not exists wa_connections_account_id_idx
  on wa_connections (account_id);

create index if not exists wa_connections_waba_id_idx
  on wa_connections (waba_id)
  where waba_id is not null and length(trim(waba_id)) > 0;

create index if not exists wa_connections_suspended_idx
  on wa_connections (suspended_by_admin)
  where suspended_by_admin = true;

-- ---------------------------------------------------------------------------
-- wa_phone_numbers
-- ---------------------------------------------------------------------------
create table if not exists wa_phone_numbers (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  connection_id uuid not null,
  phone_number_id text not null,
  display_number text,
  is_default boolean not null default false,
  live_routing boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'error', 'disconnected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (connection_id, phone_number_id),
  foreign key (connection_id, account_id)
    references wa_connections (id, account_id)
    on delete cascade
);

create unique index if not exists wa_phone_numbers_default_per_connection_uidx
  on wa_phone_numbers (connection_id)
  where is_default = true;

-- Global isolation: one live-routable Meta phone across all tenants
create unique index if not exists wa_phone_numbers_live_routing_uidx
  on wa_phone_numbers (phone_number_id)
  where live_routing = true
    and phone_number_id is not null
    and length(trim(phone_number_id)) > 0;

create index if not exists wa_phone_numbers_account_id_idx
  on wa_phone_numbers (account_id);

create index if not exists wa_phone_numbers_phone_number_id_idx
  on wa_phone_numbers (phone_number_id)
  where phone_number_id is not null;

-- ---------------------------------------------------------------------------
-- wa_connection_credentials (encrypted secrets per connection)
-- ---------------------------------------------------------------------------
create table if not exists wa_connection_credentials (
  connection_id uuid primary key,
  account_id uuid not null references accounts(id) on delete cascade,
  access_token_encrypted text,
  token_hint text,
  webhook_verify_token_encrypted text,
  app_secret_encrypted text,
  updated_at timestamptz not null default now(),
  foreign key (connection_id, account_id)
    references wa_connections (id, account_id)
    on delete cascade
);

create index if not exists wa_connection_credentials_account_id_idx
  on wa_connection_credentials (account_id);

-- ---------------------------------------------------------------------------
-- wa_connection_audit_events
-- ---------------------------------------------------------------------------
create table if not exists wa_connection_audit_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  connection_id uuid references wa_connections(id) on delete set null,
  actor_user_id uuid references portal_users(id) on delete set null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists wa_connection_audit_events_account_created_idx
  on wa_connection_audit_events (account_id, created_at desc);

create index if not exists wa_connection_audit_events_connection_idx
  on wa_connection_audit_events (connection_id, created_at desc)
  where connection_id is not null;

-- ---------------------------------------------------------------------------
-- wa_webhook_events (ledger skeleton — not wired into webhook route in Phase 4)
-- ---------------------------------------------------------------------------
create table if not exists wa_webhook_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete set null,
  connection_id uuid references wa_connections(id) on delete set null,
  phone_number_id text,
  provider_event_id text,
  payload_hash text,
  status text not null default 'received'
    check (status in ('received', 'processed', 'ignored', 'error')),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists wa_webhook_events_account_created_idx
  on wa_webhook_events (account_id, created_at desc)
  where account_id is not null;

create index if not exists wa_webhook_events_provider_event_idx
  on wa_webhook_events (provider_event_id)
  where provider_event_id is not null;

-- ---------------------------------------------------------------------------
-- Extend ES oauth states for future connection binding (nullable)
-- ---------------------------------------------------------------------------
alter table whatsapp_oauth_states
  add column if not exists connection_id uuid references wa_connections(id) on delete set null;

create index if not exists whatsapp_oauth_states_connection_id_idx
  on whatsapp_oauth_states (connection_id)
  where connection_id is not null;

-- ---------------------------------------------------------------------------
-- Idempotent backfill from legacy account_wa + wa_credentials
-- ---------------------------------------------------------------------------
insert into wa_connections (
  account_id, waba_id, connection_method, connection_status, mode, is_default,
  suspended_by_admin, suspended_at, suspended_by, reauth_required_at,
  last_wa_error, token_expires_at, last_connection_test_at, last_connection_test_ok,
  created_at, updated_at
)
select
  aw.account_id,
  aw.waba_id,
  'manual',
  coalesce(aw.connection_status, 'disconnected'),
  coalesce(aw.mode, 'demo'),
  true,
  coalesce(aw.suspended_by_admin, false),
  aw.suspended_at,
  aw.suspended_by,
  aw.reauth_required_at,
  aw.last_wa_error,
  aw.token_expires_at,
  aw.last_connection_test_at,
  aw.last_connection_test_ok,
  coalesce(aw.created_at, now()),
  coalesce(aw.updated_at, now())
from account_wa aw
where not exists (
  select 1 from wa_connections c
  where c.account_id = aw.account_id and c.is_default = true
);

-- Orphans: credentials without account_wa row
insert into wa_connections (
  account_id, waba_id, connection_method, connection_status, mode, is_default,
  created_at, updated_at
)
select
  wc.account_id,
  wc.waba_id,
  'manual',
  'pending',
  'demo',
  true,
  now(),
  now()
from wa_credentials wc
where not exists (
  select 1 from wa_connections c
  where c.account_id = wc.account_id and c.is_default = true
);

insert into wa_phone_numbers (
  account_id, connection_id, phone_number_id, display_number,
  is_default, live_routing, status, created_at, updated_at
)
select
  c.account_id,
  c.id,
  aw.phone_number_id,
  aw.display_number,
  true,
  (coalesce(aw.mode, 'demo') = 'live'
    and aw.phone_number_id is not null
    and length(trim(aw.phone_number_id)) > 0),
  case
    when aw.connection_status = 'connected' then 'active'
    when aw.connection_status = 'error' then 'error'
    when aw.connection_status = 'disconnected' then 'disconnected'
    else 'pending'
  end,
  now(),
  now()
from wa_connections c
join account_wa aw on aw.account_id = c.account_id
where c.is_default = true
  and aw.phone_number_id is not null
  and length(trim(aw.phone_number_id)) > 0
  and not exists (
    select 1 from wa_phone_numbers p
    where p.connection_id = c.id and p.phone_number_id = aw.phone_number_id
  );

-- Credentials from legacy vault (ciphertext copied as-is)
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

insert into wa_connection_audit_events (account_id, connection_id, action, detail)
select
  c.account_id,
  c.id,
  'connection.backfill',
  jsonb_build_object('source', 'account_wa', 'phase', 4)
from wa_connections c
where c.is_default = true
  and not exists (
    select 1 from wa_connection_audit_events e
    where e.connection_id = c.id and e.action = 'connection.backfill'
  );
