-- Sambhal property-dealer foundation
-- Compatible with existing core table names from the product brief.
-- Note: avoid pgcrypto extension so local PGlite demo mode works; gen_random_uuid() is used from core.

-- ========== CORE (compat) ==========
create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  product_name text not null default 'Sambhal Property',
  status text not null default 'onboarding' check (status in ('onboarding','active','suspended','demo')),
  owner_email text,
  owner_user_id text,
  is_demo boolean not null default false,
  subscription_plan text default 'starter',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists account_wa (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  waba_id text,
  phone_number_id text,
  display_number text,
  connection_status text not null default 'disconnected'
    check (connection_status in ('disconnected','pending','connected','error')),
  welcome_message text,
  auto_replies boolean not null default true,
  lead_qualification boolean not null default true,
  appointment_booking boolean not null default true,
  callback_management boolean not null default true,
  quotation_automation boolean not null default true,
  human_handover_pause_minutes int not null default 60,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id)
);

-- Server-only WhatsApp credentials (never select into client responses)
create table if not exists wa_credentials (
  account_id uuid primary key references accounts(id) on delete cascade,
  access_token_encrypted text,
  token_hint text,
  updated_at timestamptz not null default now()
);

create table if not exists account_config (
  account_id uuid primary key references accounts(id) on delete cascade,
  business_type text check (business_type in ('individual','agency','builder')),
  property_segments text[] default '{}',
  listing_intents text[] default '{}',
  cities_served text[] default '{}',
  localities_served text[] default '{}',
  business_hours jsonb default '{}'::jsonb,
  languages text[] default '{English,Hindi}',
  categories text[] default '{}',
  timezone text default 'Asia/Kolkata',
  updated_at timestamptz not null default now()
);

create table if not exists usage_caps (
  account_id uuid primary key references accounts(id) on delete cascade,
  max_jobs int not null default 4,
  max_messages_per_day int not null default 500,
  estimated_automation_cost_inr numeric(12,2) default 0,
  messages_today int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  job_type text not null,
  enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists listings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  property_code text not null,
  title text not null,
  property_type text not null,
  listing_type text not null check (listing_type in ('buy','sell','rent','lease')),
  category text not null default 'residential' check (category in ('residential','commercial','industrial')),
  city text not null,
  locality text not null,
  address text,
  lat numeric(10,7),
  lng numeric(10,7),
  price numeric(14,2) not null,
  negotiable boolean not null default true,
  bhk numeric(4,1),
  bathrooms numeric(4,1),
  area numeric(12,2),
  area_unit text default 'sqft',
  carpet_area numeric(12,2),
  builtup_area numeric(12,2),
  furnishing text,
  floor_no text,
  total_floors int,
  amenities text[] default '{}',
  description text,
  images text[] default '{}',
  video_url text,
  availability text not null default 'available'
    check (availability in ('available','under_construction','ready_to_move','sold','rented','unpublished')),
  featured boolean not null default false,
  expiry_date date,
  source text not null default 'manual' check (source in ('manual','sheet','csv','api')),
  sheet_row_id text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, property_code)
);

create index if not exists listings_account_city_idx on listings(account_id, city, locality);
create index if not exists listings_account_active_idx on listings(account_id, active, featured);

create table if not exists account_sheets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  sheet_url text,
  sheet_id text,
  tab_name text,
  last_synced_at timestamptz,
  sync_status text default 'idle',
  created_at timestamptz not null default now()
);

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  wa_id text not null,
  customer_name text,
  status text not null default 'open'
    check (status in ('open','bot','human','closed')),
  unread_count int not null default 0,
  property_context_id uuid references listings(id) on delete set null,
  human_takeover_until timestamptz,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, wa_id)
);

create table if not exists conversation_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  direction text not null check (direction in ('inbound','outbound')),
  body text not null,
  is_automated boolean not null default false,
  template_name text,
  created_at timestamptz not null default now()
);

create table if not exists visits (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  listing_id uuid references listings(id) on delete set null,
  lead_id uuid,
  customer_name text not null,
  customer_phone text not null,
  scheduled_at timestamptz not null,
  duration_minutes int not null default 45,
  status text not null default 'scheduled'
    check (status in ('scheduled','completed','no_show','cancelled','rescheduled')),
  outcome text,
  notes text,
  visitors_count int default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists hours_log (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  hours numeric(6,2) not null,
  note text,
  logged_at timestamptz not null default now()
);

create table if not exists alerts_sent (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  alert_key text not null,
  channel text not null,
  created_at timestamptz not null default now()
);

create table if not exists system_errors (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete set null,
  source text not null,
  message text not null,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists outreach_dealers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  name text,
  city text,
  opted_out boolean not null default false,
  last_contacted_at timestamptz,
  throttle_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists outreach_messages (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references outreach_dealers(id) on delete cascade,
  body text not null,
  status text not null default 'queued',
  created_at timestamptz not null default now()
);

-- ========== DEALER PROFILE / ONBOARDING / MICROSITE ==========
create table if not exists dealer_profiles (
  account_id uuid primary key references accounts(id) on delete cascade,
  business_name text not null,
  owner_name text not null,
  mobile text not null,
  whatsapp_number text,
  email text,
  business_address text,
  city text,
  logo_url text,
  profile_photo_url text,
  maps_url text,
  description text,
  onboarding_step int not null default 1,
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists microsite_templates (
  id text primary key,
  name text not null,
  description text not null
);

create table if not exists microsite_settings (
  account_id uuid primary key references accounts(id) on delete cascade,
  template_id text not null references microsite_templates(id) default 'luxury',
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
  testimonials jsonb default '[]'::jsonb,
  seo_title text,
  seo_description text,
  published boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ========== CRM ==========
create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  mobile text not null,
  whatsapp_number text,
  email text,
  interested_type text,
  preferred_location text,
  budget_min numeric(14,2),
  budget_max numeric(14,2),
  intent text check (intent in ('buy','rent','lease','sell')),
  message text,
  listing_id uuid references listings(id) on delete set null,
  source text not null default 'website',
  campaign_id uuid,
  status text not null default 'new'
    check (status in (
      'new','contacted','interested','qualified','site_visit_scheduled',
      'site_visit_completed','negotiation','quotation_sent','converted','lost','not_interested'
    )),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  score int not null default 0,
  score_label text not null default 'cold' check (score_label in ('hot','warm','cold')),
  score_explanation text,
  follow_up_at timestamptz,
  consent boolean not null default false,
  duplicate_of uuid references leads(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_account_status_idx on leads(account_id, status, score_label);

alter table visits
  drop constraint if exists visits_lead_id_fkey;
alter table visits
  add constraint visits_lead_id_fkey foreign key (lead_id) references leads(id) on delete set null;

create table if not exists lead_activities (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  activity_type text not null,
  body text,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists lead_scoring_rules (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  rule_key text not null,
  label text not null,
  points int not null,
  enabled boolean not null default true,
  unique (account_id, rule_key)
);

create table if not exists callback_requests (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  lead_id uuid references leads(id) on delete set null,
  customer_name text not null,
  phone text not null,
  preferred_at timestamptz,
  query text,
  status text not null default 'pending'
    check (status in ('pending','completed','missed','rescheduled')),
  notes text,
  next_follow_up_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists appointment_slots (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  active boolean not null default true
);

-- ========== QUOTATIONS ==========
create table if not exists quotation_templates (
  id text primary key,
  name text not null,
  description text not null
);

create table if not exists quotations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  lead_id uuid references leads(id) on delete set null,
  listing_id uuid references listings(id) on delete set null,
  template_id text not null references quotation_templates(id) default 'professional',
  quotation_number text not null,
  property_price numeric(14,2) not null default 0,
  booking_amount numeric(14,2) default 0,
  token_amount numeric(14,2) default 0,
  negotiated_price numeric(14,2) default 0,
  brokerage numeric(14,2) default 0,
  registration_charges numeric(14,2) default 0,
  maintenance numeric(14,2) default 0,
  additional_charges numeric(14,2) default 0,
  discount numeric(14,2) default 0,
  taxes numeric(14,2) default 0,
  total numeric(14,2) not null default 0,
  payment_terms text,
  validity_date date,
  special_instructions text,
  terms text,
  status text not null default 'draft'
    check (status in ('draft','sent','viewed','accepted','rejected','expired','revised')),
  view_token text unique,
  viewed_at timestamptz,
  pdf_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, quotation_number)
);

create table if not exists quotation_items (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references quotations(id) on delete cascade,
  label text not null,
  amount numeric(14,2) not null default 0
);

-- ========== GROWTH ==========
create table if not exists property_comparisons (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  share_token text not null unique,
  listing_ids uuid[] not null,
  created_at timestamptz not null default now()
);

create table if not exists brochures (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  listing_id uuid not null references listings(id) on delete cascade,
  public_token text not null unique,
  pdf_url text,
  download_count int not null default 0,
  generated_at timestamptz not null default now()
);

create table if not exists property_qr_codes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  listing_id uuid references listings(id) on delete cascade,
  kind text not null check (kind in ('property','microsite','visiting_card')),
  target_url text not null,
  scan_count int not null default 0,
  enquiry_count int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  source text not null,
  medium text,
  campaign_key text not null,
  listing_id uuid references listings(id) on delete set null,
  landing_path text,
  spend_inr numeric(12,2) default 0,
  created_at timestamptz not null default now(),
  unique (account_id, campaign_key)
);

alter table leads
  drop constraint if exists leads_campaign_id_fkey;
alter table leads
  add constraint leads_campaign_id_fkey foreign key (campaign_id) references marketing_campaigns(id) on delete set null;

create table if not exists campaign_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid references marketing_campaigns(id) on delete set null,
  event_type text not null,
  listing_id uuid references listings(id) on delete set null,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists website_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  event_type text not null,
  path text,
  listing_id uuid references listings(id) on delete set null,
  source text,
  campaign_key text,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists notification_preferences (
  account_id uuid primary key references accounts(id) on delete cascade,
  email_leads boolean not null default true,
  whatsapp_leads boolean not null default true,
  visit_reminders boolean not null default true,
  callback_reminders boolean not null default true,
  quotation_alerts boolean not null default true
);

create table if not exists automation_rules (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  trigger_key text not null,
  wait_hours int not null default 24,
  template_name text,
  max_attempts int not null default 3,
  stop_on text[] default '{converted,opted_out,human_takeover}',
  enabled boolean not null default true,
  config jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists automation_execution_logs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  rule_id uuid references automation_rules(id) on delete set null,
  lead_id uuid references leads(id) on delete set null,
  status text not null,
  detail text,
  created_at timestamptz not null default now()
);

create table if not exists conversation_notes (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists quick_replies (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  title text not null,
  body text not null
);

-- Seed static template catalogs
insert into microsite_templates (id, name, description) values
  ('luxury', 'Luxury Real Estate', 'Premium photography-first presentation for high-end inventory'),
  ('marketplace', 'Modern Property Marketplace', 'Search-first marketplace with strong filters'),
  ('professional', 'Professional Property Dealer', 'Business-focused local expertise layout')
on conflict (id) do nothing;

insert into quotation_templates (id, name, description) values
  ('professional', 'Professional Property Quotation', 'Clean formal quotation for agencies'),
  ('luxury', 'Premium Luxury Property Proposal', 'Elegant proposal for premium inventory'),
  ('simple', 'Simple Property Price Estimate', 'Lightweight estimate sheet')
on conflict (id) do nothing;
