-- Phase 2 distribution engine: expanded publication statuses + DB-backed jobs
-- Additive. Compatible with PGlite and Postgres.

-- Normalize legacy status values before tightening the check constraint.
update portal_listings
set status = 'awaiting_approval'
where status in ('publishing_pending', 'update_pending');

update portal_listings
set status = 'processing'
where status = 'delist_pending';

alter table portal_listings drop constraint if exists portal_listings_status_check;
alter table portal_listings
  add constraint portal_listings_status_check check (status in (
    'draft',
    'validation_failed',
    'queued',
    'processing',
    'awaiting_approval',
    'published',
    'rejected',
    'failed',
    'expired',
    'delisted',
    'demo_simulated'
  ));

create table if not exists portal_publish_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  listing_id uuid not null references listings(id) on delete cascade,
  portal_listing_id uuid references portal_listings(id) on delete set null,
  portal_code text not null
    check (portal_code in ('99acres','housing','magicbricks','justdial','nobroker')),
  action text not null check (action in ('publish','update','delist','retry')),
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

create index if not exists portal_publish_jobs_poll_idx
  on portal_publish_jobs(status, available_at, created_at);

create index if not exists portal_publish_jobs_account_idx
  on portal_publish_jobs(account_id, created_at desc);

create index if not exists portal_publish_jobs_listing_idx
  on portal_publish_jobs(account_id, listing_id, portal_code);
