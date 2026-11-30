-- Multi-portal property distribution & lead synchronization (additive)
-- PGlite / legacy SQL path. Do not apply together with a conflicting Prisma baseline
-- on an empty database — use one migrate path per DB.

create table if not exists portal_accounts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  portal_code text not null
    check (portal_code in ('99acres','housing','magicbricks','justdial','nobroker')),
  display_name text not null,
  mode text not null default 'demo' check (mode in ('demo','live')),
  connection_status text not null default 'not_connected'
    check (connection_status in (
      'demo_mode','not_connected','awaiting_credentials','pending_approval','connected','error'
    )),
  account_external_id text,
  account_label text,
  credentials_encrypted text,
  credentials_hint text,
  api_available boolean not null default false,
  can_publish boolean not null default false,
  can_sync_leads boolean not null default false,
  last_sync_at timestamptz,
  last_error text,
  setup_notes text,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, portal_code)
);

create index if not exists portal_accounts_account_idx on portal_accounts(account_id);
create index if not exists portal_accounts_status_idx on portal_accounts(account_id, connection_status);

create table if not exists portal_integrations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  portal_account_id uuid not null references portal_accounts(id) on delete cascade,
  portal_code text not null
    check (portal_code in ('99acres','housing','magicbricks','justdial','nobroker')),
  strategy text not null
    check (strategy in ('rest_api','xml_feed','csv_export','manual')),
  capabilities jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, portal_code)
);

create index if not exists portal_integrations_account_idx on portal_integrations(account_id);

create table if not exists portal_listings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  listing_id uuid not null references listings(id) on delete cascade,
  portal_account_id uuid not null references portal_accounts(id) on delete cascade,
  portal_code text not null
    check (portal_code in ('99acres','housing','magicbricks','justdial','nobroker')),
  external_listing_id text,
  status text not null default 'draft'
    check (status in (
      'draft','publishing_pending','published','update_pending','delist_pending','failed','demo_simulated'
    )),
  last_payload jsonb,
  last_error text,
  published_at timestamptz,
  delisted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, listing_id, portal_code)
);

create index if not exists portal_listings_account_idx on portal_listings(account_id, portal_code);
create index if not exists portal_listings_listing_idx on portal_listings(account_id, listing_id);
create index if not exists portal_listings_external_idx
  on portal_listings(account_id, portal_code, external_listing_id);

create table if not exists portal_sync_logs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  portal_code text not null
    check (portal_code in ('99acres','housing','magicbricks','justdial','nobroker')),
  portal_listing_id uuid references portal_listings(id) on delete set null,
  listing_id uuid references listings(id) on delete set null,
  action text not null,
  status text not null check (status in ('success','failed','demo','pending')),
  request_meta jsonb not null default '{}'::jsonb,
  response_meta jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists portal_sync_logs_account_idx
  on portal_sync_logs(account_id, created_at desc);

create table if not exists portal_webhook_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  portal_code text not null
    check (portal_code in ('99acres','housing','magicbricks','justdial','nobroker')),
  event_id text,
  payload jsonb not null,
  headers_meta jsonb not null default '{}'::jsonb,
  processing_status text not null default 'received'
    check (processing_status in ('received','processed','duplicate','failed')),
  lead_id uuid references leads(id) on delete set null,
  error_message text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create unique index if not exists portal_webhook_events_dedupe_idx
  on portal_webhook_events(portal_code, event_id)
  where event_id is not null;

create index if not exists portal_webhook_events_account_idx
  on portal_webhook_events(account_id, created_at desc);

alter table leads
  add column if not exists external_lead_id text;

alter table leads
  add column if not exists portal_listing_id uuid;

alter table leads
  drop constraint if exists leads_portal_listing_id_fkey;
alter table leads
  add constraint leads_portal_listing_id_fkey
  foreign key (portal_listing_id) references portal_listings(id) on delete set null;

create index if not exists leads_account_source_idx on leads(account_id, source);
create index if not exists leads_account_external_idx
  on leads(account_id, external_lead_id)
  where external_lead_id is not null;

create table if not exists portal_audit_logs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  actor_user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists portal_audit_logs_account_idx
  on portal_audit_logs(account_id, created_at desc);
