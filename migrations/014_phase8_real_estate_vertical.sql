-- Phase 8: Real estate vertical alignment — multi-brand, CRM ops, WA bot/routing,
-- Ad Manager foundations, inventory CSV, DPDP consent, feature governance.
-- Additive only. Does not delete historical lead score columns (deprecated / unused).

-- ---------------------------------------------------------------------------
-- 1. Brands & projects (Tenant → Brands → Projects → Properties)
-- ---------------------------------------------------------------------------
create table if not exists brands (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  slug text not null,
  logo_url text,
  primary_color text default '#0F3D2E',
  accent_color text default '#C4A35A',
  theme jsonb not null default '{}'::jsonb,
  contact_phone text,
  contact_email text,
  contact_whatsapp text,
  description text,
  seo_title text,
  seo_description text,
  is_default boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, slug)
);
create index if not exists brands_account_idx on brands(account_id, active);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  brand_id uuid not null references brands(id) on delete cascade,
  name text not null,
  slug text not null,
  project_type text default 'residential'
    check (project_type in ('residential','commercial','mixed','plot','other')),
  status text not null default 'active'
    check (status in ('upcoming','active','completed','archived')),
  city text,
  locality text,
  state text,
  pincode text,
  address text,
  lat numeric(10,7),
  lng numeric(10,7),
  price_min numeric(14,2),
  price_max numeric(14,2),
  amenities text[] default '{}',
  gallery text[] default '{}',
  description text,
  location_highlights text,
  seo_title text,
  seo_description text,
  microsite_path text,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, slug)
);
create index if not exists projects_account_brand_idx on projects(account_id, brand_id);
create index if not exists projects_account_published_idx on projects(account_id, published);

-- Link listings / leads / microsite to brand & project (nullable for legacy rows)
alter table listings add column if not exists brand_id uuid references brands(id) on delete set null;
alter table listings add column if not exists project_id uuid references projects(id) on delete set null;
alter table listings add column if not exists state text;
alter table listings add column if not exists pincode text;
create index if not exists listings_brand_idx on listings(account_id, brand_id);
create index if not exists listings_project_idx on listings(account_id, project_id);

alter table leads add column if not exists brand_id uuid references brands(id) on delete set null;
alter table leads add column if not exists project_id uuid references projects(id) on delete set null;
alter table leads add column if not exists source_channel text;
alter table leads add column if not exists source_detail text;
alter table leads add column if not exists whatsapp_consent boolean not null default false;
create index if not exists leads_brand_idx on leads(account_id, brand_id);
create index if not exists leads_project_idx on leads(account_id, project_id);
create index if not exists leads_source_channel_idx on leads(account_id, source_channel);

-- Brand-scoped microsite settings (account-level microsite_settings retained for URL compat)
create table if not exists brand_microsite_settings (
  brand_id uuid primary key references brands(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  template_id text not null default 'luxury' references microsite_templates(id),
  logo_url text,
  primary_color text default '#0F3D2E',
  accent_color text default '#C4A35A',
  banner_images text[] default '{}',
  contact_phone text,
  contact_email text,
  contact_whatsapp text,
  website_path text,
  custom_domain text,
  sections jsonb not null default '{}'::jsonb,
  hero_title text,
  hero_subtitle text,
  about_text text,
  why_choose_us text[] default '{}',
  testimonials jsonb not null default '[]'::jsonb,
  seo_title text,
  seo_description text,
  published boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists brand_microsite_account_idx on brand_microsite_settings(account_id);

-- ---------------------------------------------------------------------------
-- 2. Lead operational statuses (V1) — keep legacy values for historical rows
-- ---------------------------------------------------------------------------
alter table leads drop constraint if exists leads_status_check;
alter table leads add constraint leads_status_check check (status in (
  'new','contacted','interested','site_visit_scheduled','follow_up_required',
  'converted','lost',
  -- legacy / compatibility
  'qualified','site_visit_completed','negotiation','quotation_sent',
  'not_interested','opted_out'
));

-- Score columns retained for history but no longer written by application code.
comment on column leads.score is 'DEPRECATED Phase 8 — historical only; do not compute or display in V1';
comment on column leads.score_label is 'DEPRECATED Phase 8 — historical only';
comment on column leads.score_explanation is 'DEPRECATED Phase 8 — historical only';

-- ---------------------------------------------------------------------------
-- 3. Feature entitlements (plan + per-tenant overrides)
-- plan_features remains key/value rows (feature_key / feature_value).
-- New keys are seeded via ensureSubscriptionPlans() in application code.
-- ---------------------------------------------------------------------------
create table if not exists account_feature_overrides (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  feature_key text not null,
  enabled boolean,
  limit_value int,
  reason text,
  set_by_user_id uuid references portal_users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (account_id, feature_key)
);

create table if not exists feature_access_history (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  feature_key text not null,
  action text not null check (action in ('enabled','disabled','limit_changed','access_denied','upgrade_prompt')),
  detail jsonb not null default '{}'::jsonb,
  actor_user_id uuid references portal_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists feature_access_history_account_idx
  on feature_access_history(account_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. Inventory CSV import / export history
-- ---------------------------------------------------------------------------
create table if not exists inventory_import_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  brand_id uuid references brands(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  filename text,
  status text not null default 'uploaded'
    check (status in (
      'uploaded','mapped','previewed','validating','importing',
      'completed','failed','cancelled'
    )),
  mode text not null default 'create'
    check (mode in ('create','update','upsert')),
  column_mapping jsonb not null default '{}'::jsonb,
  raw_preview jsonb not null default '[]'::jsonb,
  validation_errors jsonb not null default '[]'::jsonb,
  duplicate_report jsonb not null default '[]'::jsonb,
  stats jsonb not null default '{}'::jsonb,
  confirmed boolean not null default false,
  created_by uuid references portal_users(id) on delete set null,
  error_message text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists inventory_import_jobs_account_idx
  on inventory_import_jobs(account_id, created_at desc);

create table if not exists inventory_export_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  brand_id uuid references brands(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  filename text,
  filters jsonb not null default '{}'::jsonb,
  row_count int not null default 0,
  created_by uuid references portal_users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. WhatsApp conversation control + agent availability + bot config
-- ---------------------------------------------------------------------------
alter table conversations add column if not exists control_mode text
  default 'BOT_ACTIVE'
  check (control_mode is null or control_mode in ('BOT_ACTIVE','HUMAN_TAKEOVER'));
alter table conversations add column if not exists takeover_reason text;
alter table conversations add column if not exists takeover_at timestamptz;
alter table conversations add column if not exists release_at timestamptz;
alter table conversations add column if not exists brand_id uuid references brands(id) on delete set null;

-- Backfill control_mode from legacy status
update conversations set control_mode='HUMAN_TAKEOVER'
  where status='human' and (control_mode is null or control_mode='BOT_ACTIVE');
update conversations set control_mode=coalesce(control_mode,'BOT_ACTIVE')
  where control_mode is null;

alter table portal_users add column if not exists agent_availability text
  default 'available'
  check (agent_availability is null or agent_availability in (
    'available','busy','lunch_break','on_leave','checked_out'
  ));
alter table portal_users add column if not exists routing_weight numeric(6,2) not null default 1;
alter table portal_users add column if not exists max_active_conversations int not null default 20;
alter table portal_users add column if not exists is_routing_agent boolean not null default true;

create table if not exists conversation_handovers (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  from_mode text not null,
  to_mode text not null,
  agent_user_id uuid references portal_users(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists conversation_handovers_conv_idx
  on conversation_handovers(conversation_id, created_at desc);

create table if not exists agent_assignment_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  conversation_id uuid references conversations(id) on delete set null,
  lead_id uuid references leads(id) on delete set null,
  agent_user_id uuid references portal_users(id) on delete set null,
  strategy text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists agent_assignment_events_account_idx
  on agent_assignment_events(account_id, created_at desc);

create table if not exists wa_bot_configs (
  account_id uuid primary key references accounts(id) on delete cascade,
  enabled boolean not null default false,
  preferred_language text not null default 'auto'
    check (preferred_language in ('auto','en','hi','hinglish')),
  tone text not null default 'friendly',
  greeting_style text,
  business_introduction text,
  brand_information text,
  projects_context text,
  business_location text,
  escalation_rules text,
  site_visit_instructions text,
  contact_details text,
  instruction_prompt text,
  model_provider text not null default 'openai',
  model_name text default 'gpt-4o-mini',
  max_tokens_per_reply int not null default 400,
  monthly_token_budget int not null default 200000,
  tokens_used_month int not null default 0,
  token_period_ym text,
  rate_limit_per_minute int not null default 20,
  updated_at timestamptz not null default now()
);

create table if not exists wa_bot_logs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  conversation_id uuid references conversations(id) on delete set null,
  lead_id uuid references leads(id) on delete set null,
  direction text not null check (direction in ('inbound','outbound','system')),
  language text,
  prompt_tokens int not null default 0,
  completion_tokens int not null default 0,
  model_name text,
  body text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists wa_bot_logs_account_idx on wa_bot_logs(account_id, created_at desc);

create table if not exists agent_routing_config (
  account_id uuid primary key references accounts(id) on delete cascade,
  strategy text not null default 'round_robin'
    check (strategy in ('round_robin','workload','weighted','manual')),
  fallback_message text,
  notify_admin_on_queue boolean not null default true,
  max_queue_wait_minutes int not null default 30,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 6. Ad Manager (Meta) — connections & lead sync (no fabricated metrics)
-- ---------------------------------------------------------------------------
create table if not exists meta_ad_connections (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  brand_id uuid references brands(id) on delete set null,
  mode text not null default 'demo' check (mode in ('demo','live')),
  connection_status text not null default 'not_connected'
    check (connection_status in (
      'not_connected','pending','connected','error','disconnected'
    )),
  meta_business_id text,
  meta_ad_account_id text,
  facebook_page_id text,
  facebook_page_name text,
  instagram_account_id text,
  instagram_account_name text,
  credentials_encrypted text,
  credentials_hint text,
  token_expires_at timestamptz,
  last_connection_test_at timestamptz,
  last_connection_test_ok boolean,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id)
);

create table if not exists meta_ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  connection_id uuid not null references meta_ad_connections(id) on delete cascade,
  brand_id uuid references brands(id) on delete set null,
  listing_id uuid references listings(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  external_campaign_id text,
  name text not null,
  status text not null default 'draft'
    check (status in ('draft','active','paused','completed','error','demo')),
  objective text,
  daily_budget numeric(14,2),
  lifetime_budget numeric(14,2),
  currency text default 'INR',
  spend_to_date numeric(14,2) default 0,
  leads_count int not null default 0,
  performance jsonb not null default '{}'::jsonb,
  demo boolean not null default true,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists meta_ad_campaigns_account_idx
  on meta_ad_campaigns(account_id, created_at desc);

create table if not exists meta_ad_lead_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid references meta_ad_campaigns(id) on delete set null,
  connection_id uuid references meta_ad_connections(id) on delete set null,
  external_lead_id text,
  lead_id uuid references leads(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  processing_status text not null default 'received'
    check (processing_status in ('received','processed','duplicate','failed')),
  error_message text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create unique index if not exists meta_ad_lead_events_ext_idx
  on meta_ad_lead_events(account_id, external_lead_id)
  where external_lead_id is not null;

-- ---------------------------------------------------------------------------
-- 7. DPDP consent ledger & retention
-- ---------------------------------------------------------------------------
create table if not exists consent_records (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  lead_id uuid references leads(id) on delete set null,
  subject_mobile text,
  subject_email text,
  purpose text not null,
  channel text not null
    check (channel in (
      'website','whatsapp','meta_ads','phone','email','portal','manual','other'
    )),
  granted boolean not null,
  source text,
  policy_version text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists consent_records_account_idx
  on consent_records(account_id, created_at desc);
create index if not exists consent_records_lead_idx on consent_records(lead_id);

create table if not exists communication_preferences (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  lead_id uuid references leads(id) on delete set null,
  mobile text,
  email text,
  whatsapp_opt_in boolean not null default false,
  sms_opt_in boolean not null default false,
  email_opt_in boolean not null default false,
  ads_opt_in boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (account_id, mobile)
);

create table if not exists data_retention_policies (
  account_id uuid primary key references accounts(id) on delete cascade,
  lead_retention_days int not null default 730,
  conversation_retention_days int not null default 365,
  consent_retention_days int not null default 2555,
  auto_delete_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists privacy_audit_logs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  action text not null,
  entity_type text,
  entity_id text,
  detail jsonb not null default '{}'::jsonb,
  actor_user_id uuid references portal_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists privacy_audit_logs_account_idx
  on privacy_audit_logs(account_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 8. Platform announcements & support (super admin ops)
-- ---------------------------------------------------------------------------
create table if not exists platform_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience text not null default 'all'
    check (audience in ('all','dealers','admins')),
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists support_requests (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  subject text not null,
  body text not null,
  status text not null default 'open'
    check (status in ('open','in_progress','resolved','closed')),
  created_by uuid references portal_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 9. Seed default brand per existing non-admin account (idempotent)
-- ---------------------------------------------------------------------------
insert into brands (account_id, name, slug, is_default, active)
select a.id,
       coalesce(dp.business_name, a.product_name, a.slug),
       a.slug,
       true,
       true
from accounts a
left join dealer_profiles dp on dp.account_id = a.id
where a.slug <> 'sambhal-admin'
  and not exists (select 1 from brands b where b.account_id = a.id and b.is_default = true);

update listings l
set brand_id = b.id
from brands b
where b.account_id = l.account_id and b.is_default = true and l.brand_id is null;

update leads l
set brand_id = b.id
from brands b
where b.account_id = l.account_id and b.is_default = true and l.brand_id is null;
