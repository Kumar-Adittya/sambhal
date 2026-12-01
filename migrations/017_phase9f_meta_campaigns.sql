-- Phase 9F Release B: Meta Ads campaign / ad set / creative / insights foundation
-- Additive; preserves existing meta_ad_connections, assets, and lead events.

-- Expand campaign lifecycle (local drafts ≠ Meta-confirmed states)
alter table meta_ad_campaigns
  drop constraint if exists meta_ad_campaigns_status_check;

alter table meta_ad_campaigns
  add constraint meta_ad_campaigns_status_check
  check (status in (
    'demo','draft','ready','publishing','published','active','paused',
    'rejected','failed','archived','completed','error'
  ));

alter table meta_ad_campaigns
  add column if not exists meta_ad_account_id text,
  add column if not exists facebook_page_id text,
  add column if not exists instagram_actor_id text,
  add column if not exists special_ad_categories jsonb not null default '["HOUSING"]'::jsonb,
  add column if not exists special_ad_category_country jsonb not null default '["IN"]'::jsonb,
  add column if not exists buying_type text not null default 'AUCTION',
  add column if not exists budget_level text not null default 'adset'
    check (budget_level in ('campaign','adset')),
  add column if not exists publish_mode text not null default 'demo'
    check (publish_mode in ('demo','live')),
  add column if not exists lifecycle_status text not null default 'draft',
  add column if not exists effective_status text,
  add column if not exists last_error text,
  add column if not exists last_meta_error jsonb,
  add column if not exists published_at timestamptz,
  add column if not exists publish_idempotency_key text,
  add column if not exists template_key text,
  add column if not exists start_time timestamptz,
  add column if not exists end_time timestamptz,
  add column if not exists timezone text default 'Asia/Kolkata',
  add column if not exists review_snapshot jsonb not null default '{}'::jsonb;

create unique index if not exists meta_ad_campaigns_idempotency_idx
  on meta_ad_campaigns(account_id, publish_idempotency_key)
  where publish_idempotency_key is not null;

create table if not exists meta_ad_sets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid not null references meta_ad_campaigns(id) on delete cascade,
  external_adset_id text,
  name text not null,
  status text not null default 'draft'
    check (status in (
      'demo','draft','ready','publishing','published','active','paused',
      'rejected','failed','archived','error'
    )),
  optimization_goal text,
  billing_event text,
  destination_type text,
  bid_strategy text,
  bid_amount numeric(14,2),
  daily_budget numeric(14,2),
  lifetime_budget numeric(14,2),
  currency text default 'INR',
  targeting jsonb not null default '{}'::jsonb,
  placements jsonb not null default '{}'::jsonb,
  promoted_object jsonb not null default '{}'::jsonb,
  start_time timestamptz,
  end_time timestamptz,
  facebook_page_id text,
  instagram_actor_id text,
  last_error text,
  last_meta_error jsonb,
  demo boolean not null default true,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists meta_ad_sets_account_idx
  on meta_ad_sets(account_id, campaign_id, created_at desc);

create table if not exists meta_ad_creatives (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  connection_id uuid references meta_ad_connections(id) on delete set null,
  external_creative_id text,
  name text not null,
  status text not null default 'draft'
    check (status in ('draft','uploaded','published','failed','archived','demo')),
  format text not null default 'image'
    check (format in ('image','video','carousel')),
  primary_text text,
  headline text,
  description text,
  call_to_action text,
  destination_url text,
  lead_form_id text,
  facebook_page_id text,
  instagram_actor_id text,
  media_url text,
  media_storage_key text,
  media_mime text,
  media_bytes int,
  media_width int,
  media_height int,
  media_duration_sec numeric(10,2),
  preview_html text,
  preview_source text
    check (preview_source is null or preview_source in ('local','meta')),
  object_story_spec jsonb not null default '{}'::jsonb,
  last_error text,
  demo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists meta_ad_creatives_account_idx
  on meta_ad_creatives(account_id, created_at desc);

create table if not exists meta_ads (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid not null references meta_ad_campaigns(id) on delete cascade,
  adset_id uuid not null references meta_ad_sets(id) on delete cascade,
  creative_id uuid references meta_ad_creatives(id) on delete set null,
  external_ad_id text,
  name text not null,
  status text not null default 'draft'
    check (status in (
      'demo','draft','ready','publishing','published','active','paused',
      'rejected','failed','archived','error'
    )),
  effective_status text,
  last_error text,
  last_meta_error jsonb,
  demo boolean not null default true,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists meta_ads_account_idx
  on meta_ads(account_id, campaign_id, created_at desc);

create table if not exists meta_ad_publish_attempts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid not null references meta_ad_campaigns(id) on delete cascade,
  idempotency_key text not null,
  actor_user_id uuid,
  status text not null default 'started'
    check (status in (
      'started','partial','succeeded','failed','cancelled','duplicate'
    )),
  review_snapshot jsonb not null default '{}'::jsonb,
  meta_campaign_id text,
  meta_adset_ids jsonb not null default '[]'::jsonb,
  meta_ad_ids jsonb not null default '[]'::jsonb,
  error_message text,
  error_detail jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, idempotency_key)
);

create table if not exists meta_ad_insights_snapshots (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  object_type text not null check (object_type in ('account','campaign','adset','ad')),
  object_id text not null,
  sambhal_campaign_id uuid references meta_ad_campaigns(id) on delete set null,
  date_start date not null,
  date_stop date not null,
  currency text,
  metrics jsonb not null default '{}'::jsonb,
  unavailable_metrics jsonb not null default '[]'::jsonb,
  raw jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now(),
  unique (account_id, object_type, object_id, date_start, date_stop)
);
create index if not exists meta_ad_insights_account_idx
  on meta_ad_insights_snapshots(account_id, object_type, synced_at desc);

create table if not exists meta_insights_sync_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued','processing','completed','failed')),
  trigger text not null default 'manual'
    check (trigger in ('manual','scheduled','publish')),
  date_preset text,
  time_range jsonb,
  attempts int not null default 0,
  max_attempts int not null default 5,
  available_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  error_message text,
  result_meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists meta_insights_sync_jobs_queue_idx
  on meta_insights_sync_jobs(status, available_at);

-- Lead attribution extensions (additive)
alter table meta_ad_lead_events
  add column if not exists meta_form_id text,
  add column if not exists meta_page_id text,
  add column if not exists meta_campaign_id text,
  add column if not exists meta_adset_id text,
  add column if not exists meta_ad_id text,
  add column if not exists platform text,
  add column if not exists lead_created_time timestamptz;
