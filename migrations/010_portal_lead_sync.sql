-- Phase 3: centralized lead sync — assignment, async webhook jobs, analytics helpers
-- Additive for PGlite + Postgres.

alter table leads
  add column if not exists assigned_to_user_id uuid;

alter table leads
  drop constraint if exists leads_assigned_to_user_id_fkey;
alter table leads
  add constraint leads_assigned_to_user_id_fkey
  foreign key (assigned_to_user_id) references portal_users(id) on delete set null;

create index if not exists leads_account_assigned_idx
  on leads(account_id, assigned_to_user_id);

create table if not exists lead_assignment_rules (
  account_id uuid primary key references accounts(id) on delete cascade,
  strategy text not null default 'property_owner'
    check (strategy in ('round_robin','manual','location','property_owner')),
  default_user_id uuid references portal_users(id) on delete set null,
  enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists portal_webhook_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  portal_code text not null
    check (portal_code in ('99acres','housing','magicbricks','justdial','nobroker')),
  webhook_event_id uuid references portal_webhook_events(id) on delete cascade,
  channel text not null default 'webhook'
    check (channel in ('webhook','email','api','poll')),
  status text not null default 'queued'
    check (status in ('queued','processing','completed','failed','cancelled')),
  attempts int not null default 0,
  max_attempts int not null default 3,
  demo boolean not null default false,
  request_meta jsonb not null default '{}'::jsonb,
  result_meta jsonb not null default '{}'::jsonb,
  last_error text,
  available_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists portal_webhook_jobs_poll_idx
  on portal_webhook_jobs(status, available_at, created_at);

create index if not exists portal_webhook_jobs_account_idx
  on portal_webhook_jobs(account_id, created_at desc);

-- Allow retry / queued states on webhook events without breaking existing rows.
alter table portal_webhook_events drop constraint if exists portal_webhook_events_processing_status_check;
alter table portal_webhook_events
  add constraint portal_webhook_events_processing_status_check
  check (processing_status in (
    'received','queued','processing','processed','duplicate','failed','retrying'
  ));
