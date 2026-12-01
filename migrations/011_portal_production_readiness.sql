-- Phase 5: production readiness — lifecycle statuses, token expiry, feeds, dead-letter
-- Additive. Demo Mode rows remain valid.

alter table portal_accounts drop constraint if exists portal_accounts_connection_status_check;
alter table portal_accounts
  add constraint portal_accounts_connection_status_check
  check (connection_status in (
    'demo_mode','not_connected','awaiting_credentials','pending_approval',
    'testing','connected','partially_connected','error'
  ));

alter table portal_accounts
  add column if not exists token_expires_at timestamptz;
alter table portal_accounts
  add column if not exists last_connection_test_at timestamptz;
alter table portal_accounts
  add column if not exists last_connection_test_ok boolean;
alter table portal_accounts
  add column if not exists webhook_url text;
alter table portal_accounts
  add column if not exists production_notes text;

create table if not exists portal_feed_exports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  portal_code text not null
    check (portal_code in ('99acres','housing','magicbricks','justdial','nobroker')),
  format text not null check (format in ('xml','csv','json')),
  listing_ids jsonb not null default '[]'::jsonb,
  validation_ok boolean not null default false,
  validation_issues jsonb not null default '[]'::jsonb,
  byte_size int not null default 0,
  checksum text,
  demo boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists portal_feed_exports_account_idx
  on portal_feed_exports(account_id, created_at desc);

create table if not exists portal_dead_letter_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  portal_code text not null
    check (portal_code in ('99acres','housing','magicbricks','justdial','nobroker')),
  job_kind text not null check (job_kind in ('publish','webhook')),
  source_job_id uuid,
  payload jsonb not null default '{}'::jsonb,
  last_error text,
  attempts int not null default 0,
  resolved boolean not null default false,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists portal_dead_letter_open_idx
  on portal_dead_letter_jobs(account_id, resolved, created_at desc);

create table if not exists portal_data_retention (
  account_id uuid primary key references accounts(id) on delete cascade,
  sync_log_days int not null default 90,
  webhook_event_days int not null default 90,
  dead_letter_days int not null default 180,
  mask_pii_in_logs boolean not null default true,
  updated_at timestamptz not null default now()
);
