-- Call campaign / voice domain (parallel to message campaigns).
-- Does not alter marketing_campaigns channel CHECKs for WA/SMS/email.

alter table leads add column if not exists phone_consent boolean;

alter table communication_preferences add column if not exists phone_opt_in boolean not null default false;

-- Widen suppression + pricing CHECKs to include call (drop/re-add).
alter table suppression_list drop constraint if exists suppression_list_channel_check;
alter table suppression_list
  add constraint suppression_list_channel_check
  check (channel in ('sms', 'email', 'whatsapp', 'call'));

alter table tenant_channels drop constraint if exists tenant_channels_channel_check;
alter table tenant_channels
  add constraint tenant_channels_channel_check
  check (channel in ('sms', 'email', 'whatsapp', 'call'));

alter table provider_pricing drop constraint if exists provider_pricing_channel_check;
alter table provider_pricing
  add constraint provider_pricing_channel_check
  check (channel in ('sms', 'email', 'whatsapp', 'call'));

alter table communication_usage drop constraint if exists communication_usage_channel_check;
alter table communication_usage
  add constraint communication_usage_channel_check
  check (channel in ('sms', 'email', 'whatsapp', 'call'));

insert into provider_pricing (
  channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label
)
select 'call', 'outbound', 'IN', 100, 40, 1800, 'attempt'
where not exists (
  select 1 from provider_pricing
  where channel = 'call' and category = 'outbound' and destination = 'IN'
);

create table if not exists voice_providers (
  id text primary key,
  display_name text not null,
  ownership text not null check (ownership in ('central', 'dealer')),
  status text not null default 'available'
    check (status in ('available', 'sandbox_only', 'blocked', 'deprecated')),
  capabilities jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

insert into voice_providers (id, display_name, ownership, status, capabilities)
values
  ('mock', 'Mock Voice (sandbox)', 'central', 'sandbox_only',
   '{"click_to_call":true,"outbound_auto":true,"ivr":true,"recording":true,"tts":true,"dtmf":true,"transfer":true}'::jsonb),
  ('exotel', 'Exotel', 'central', 'sandbox_only',
   '{"click_to_call":true,"outbound_auto":true,"ivr":true,"recording":true,"tts":false,"dtmf":true,"transfer":true}'::jsonb),
  ('knowlarity', 'Knowlarity', 'central', 'blocked',
   '{"click_to_call":false,"outbound_auto":false,"ivr":false,"recording":false}'::jsonb),
  ('myoperator', 'MyOperator', 'central', 'blocked',
   '{"click_to_call":false,"outbound_auto":false,"ivr":false,"recording":false}'::jsonb),
  ('ozonetel', 'Ozonetel', 'central', 'blocked',
   '{"click_to_call":false,"outbound_auto":false,"ivr":false,"recording":false}'::jsonb)
on conflict (id) do nothing;

create table if not exists voice_provider_credentials (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  provider_id text not null references voice_providers(id),
  scope text not null default 'tenant' check (scope in ('platform', 'tenant')),
  status text not null default 'not_configured'
    check (status in ('not_configured', 'configured', 'verified', 'suspended')),
  public_config jsonb not null default '{}'::jsonb,
  secret_encrypted text,
  webhook_secret_hint text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists voice_provider_credentials_tenant_provider_uidx
  on voice_provider_credentials (account_id, provider_id)
  where account_id is not null;

create index if not exists voice_provider_credentials_provider_idx
  on voice_provider_credentials (provider_id, status);

create table if not exists voice_scripts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  language text not null default 'en-IN',
  voice_key text,
  introduction text,
  main_message text not null default '',
  closing_message text,
  audio_storage_key text,
  tts_enabled boolean not null default false,
  variables jsonb not null default '[]'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists voice_scripts_account_idx
  on voice_scripts (account_id, status, created_at desc);

create table if not exists voice_ivr_flows (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  definition jsonb not null default '{"nodes":[],"edges":[]}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'validated', 'archived')),
  validation_errors jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists voice_ivr_flows_account_idx
  on voice_ivr_flows (account_id, status);

create table if not exists voice_campaigns (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  description text,
  objective text,
  mode text not null check (mode in ('agent_assisted', 'automated', 'ivr')),
  status text not null default 'DRAFT'
    check (status in (
      'DRAFT', 'READY', 'SCHEDULED', 'QUEUED', 'RUNNING',
      'PAUSED', 'COMPLETED', 'FAILED', 'CANCELLED'
    )),
  timezone text not null default 'Asia/Kolkata',
  starts_at timestamptz,
  ends_at timestamptz,
  calling_hours jsonb not null default '{"start":"09:00","end":"19:00","days":[1,2,3,4,5,6]}'::jsonb,
  daily_call_limit int not null default 500 check (daily_call_limit >= 0),
  max_concurrent int not null default 5 check (max_concurrent >= 1 and max_concurrent <= 100),
  max_attempts int not null default 2 check (max_attempts >= 1 and max_attempts <= 10),
  retry_interval_minutes int not null default 60 check (retry_interval_minutes >= 5),
  assignment_strategy text not null default 'manual'
    check (assignment_strategy in ('manual', 'round_robin', 'workload', 'team')),
  script_id uuid references voice_scripts(id) on delete set null,
  ivr_flow_id uuid references voice_ivr_flows(id) on delete set null,
  provider_id text references voice_providers(id),
  approved_at timestamptz,
  approved_by_user_id uuid,
  estimated_cost_paise bigint not null default 0,
  actual_cost_paise bigint not null default 0,
  audience_summary jsonb not null default '{}'::jsonb,
  options jsonb not null default '{}'::jsonb,
  created_by_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists voice_campaigns_account_status_idx
  on voice_campaigns (account_id, status, created_at desc);
create index if not exists voice_campaigns_schedule_idx
  on voice_campaigns (account_id, starts_at, status);

create table if not exists voice_campaign_audiences (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid not null references voice_campaigns(id) on delete cascade,
  source_type text not null
    check (source_type in (
      'all_eligible', 'selected_leads', 'segment', 'filtered',
      'csv_import', 'property', 'campaign_leads', 'custom'
    )),
  segment_id uuid,
  filters jsonb not null default '{}'::jsonb,
  total_matched int not null default 0,
  total_eligible int not null default 0,
  total_excluded int not null default 0,
  total_duplicates int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists voice_campaign_audiences_campaign_idx
  on voice_campaign_audiences (campaign_id);

create table if not exists voice_campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid not null references voice_campaigns(id) on delete cascade,
  lead_id uuid,
  name text,
  phone text not null,
  phone_normalized text not null,
  status text not null default 'PENDING'
    check (status in (
      'PENDING', 'QUEUED', 'CLAIMED', 'SKIPPED', 'EXCLUDED',
      'INITIATED', 'RINGING', 'ANSWERED', 'BUSY', 'NO_ANSWER',
      'FAILED', 'COMPLETED', 'CANCELLED'
    )),
  skip_reason text,
  attempts int not null default 0,
  assigned_agent_id uuid,
  claimed_by_user_id uuid,
  claimed_until timestamptz,
  next_attempt_at timestamptz,
  last_call_id uuid,
  consent_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists voice_recipients_campaign_status_idx
  on voice_campaign_recipients (campaign_id, status, next_attempt_at);
create index if not exists voice_recipients_tenant_phone_idx
  on voice_campaign_recipients (account_id, phone_normalized);
create index if not exists voice_recipients_claim_idx
  on voice_campaign_recipients (campaign_id, claimed_by_user_id, claimed_until)
  where status = 'CLAIMED';
create unique index if not exists voice_recipients_campaign_phone_uidx
  on voice_campaign_recipients (campaign_id, phone_normalized);

create table if not exists voice_agent_assignments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid not null references voice_campaigns(id) on delete cascade,
  user_id uuid not null,
  team_key text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (campaign_id, user_id)
);

create index if not exists voice_agent_assignments_campaign_idx
  on voice_agent_assignments (campaign_id, active);

create table if not exists voice_calls (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid references voice_campaigns(id) on delete set null,
  recipient_id uuid references voice_campaign_recipients(id) on delete set null,
  lead_id uuid,
  provider_id text not null references voice_providers(id),
  provider_call_id text,
  idempotency_key text not null,
  direction text not null default 'outbound'
    check (direction in ('outbound', 'click_to_call', 'transfer')),
  status text not null default 'PENDING'
    check (status in (
      'PENDING', 'QUEUED', 'INITIATED', 'RINGING', 'ANSWERED',
      'BUSY', 'NO_ANSWER', 'FAILED', 'COMPLETED', 'CANCELLED'
    )),
  agent_user_id uuid,
  from_masked text,
  to_masked text,
  duration_seconds int not null default 0,
  connected_seconds int not null default 0,
  cost_paise bigint not null default 0,
  provider_cost_paise bigint not null default 0,
  failure_reason text,
  started_at timestamptz,
  answered_at timestamptz,
  ended_at timestamptz,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists voice_calls_idempotency_uidx
  on voice_calls (account_id, idempotency_key);
create unique index if not exists voice_calls_provider_call_uidx
  on voice_calls (provider_id, provider_call_id)
  where provider_call_id is not null;
create index if not exists voice_calls_campaign_status_idx
  on voice_calls (account_id, campaign_id, status, created_at desc);
create index if not exists voice_calls_lead_idx
  on voice_calls (account_id, lead_id, created_at desc);

create table if not exists voice_call_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  call_id uuid not null references voice_calls(id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  provider_event_id text,
  created_at timestamptz not null default now()
);

create unique index if not exists voice_call_events_provider_event_uidx
  on voice_call_events (call_id, provider_event_id)
  where provider_event_id is not null;
create index if not exists voice_call_events_call_idx
  on voice_call_events (call_id, created_at);

create table if not exists voice_call_recordings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  call_id uuid not null references voice_calls(id) on delete cascade,
  storage_key text,
  provider_url text,
  duration_seconds int,
  consent_disclosed boolean not null default false,
  retention_until timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists voice_call_recordings_call_idx
  on voice_call_recordings (call_id);

create table if not exists voice_call_dispositions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  call_id uuid not null references voice_calls(id) on delete cascade,
  recipient_id uuid references voice_campaign_recipients(id) on delete set null,
  lead_id uuid,
  agent_user_id uuid,
  disposition text not null
    check (disposition in (
      'interested', 'not_interested', 'callback', 'wrong_number',
      'converted', 'no_answer', 'busy', 'voicemail', 'other'
    )),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists voice_dispositions_lead_idx
  on voice_call_dispositions (account_id, lead_id, created_at desc);

create table if not exists voice_followups (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  call_id uuid references voice_calls(id) on delete set null,
  lead_id uuid,
  agent_user_id uuid,
  due_at timestamptz not null,
  notes text,
  status text not null default 'open'
    check (status in ('open', 'done', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists voice_followups_due_idx
  on voice_followups (account_id, status, due_at);

create table if not exists voice_usage_records (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  call_id uuid references voice_calls(id) on delete set null,
  campaign_id uuid references voice_campaigns(id) on delete set null,
  provider_id text,
  units numeric(12, 4) not null default 1,
  unit_label text not null default 'attempt',
  provider_paise bigint not null default 0,
  platform_paise bigint not null default 0,
  tax_paise bigint not null default 0,
  total_paise bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists voice_usage_account_idx
  on voice_usage_records (account_id, created_at desc);

create table if not exists voice_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null,
  provider_event_id text,
  signature_valid boolean not null default false,
  account_id uuid,
  call_id uuid,
  payload_sanitized jsonb not null default '{}'::jsonb,
  processed boolean not null default false,
  error text,
  created_at timestamptz not null default now()
);

create unique index if not exists voice_webhook_events_provider_event_uidx
  on voice_webhook_events (provider_id, provider_event_id)
  where provider_event_id is not null;
create index if not exists voice_webhook_events_created_idx
  on voice_webhook_events (created_at desc);

create table if not exists voice_consent_records (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  lead_id uuid,
  phone text not null,
  lawful_basis text not null default 'consent',
  source text not null default 'manual',
  granted boolean not null,
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists voice_consent_phone_idx
  on voice_consent_records (account_id, phone, created_at desc);
