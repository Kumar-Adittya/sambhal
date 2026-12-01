-- Phase 6: Advanced WhatsApp CRM & lead automation (additive)

-- WhatsApp Cloud API config on account_wa
alter table account_wa add column if not exists webhook_verify_token_hint text;
alter table account_wa add column if not exists token_expires_at timestamptz;
alter table account_wa add column if not exists last_connection_test_at timestamptz;
alter table account_wa add column if not exists last_connection_test_ok boolean;
alter table account_wa add column if not exists graph_api_version text default 'v21.0';
alter table account_wa add column if not exists mode text not null default 'demo'
  check (mode in ('demo','live'));

alter table wa_credentials add column if not exists webhook_verify_token_encrypted text;
alter table wa_credentials add column if not exists phone_number_id text;
alter table wa_credentials add column if not exists waba_id text;
alter table wa_credentials add column if not exists app_secret_encrypted text;

-- Conversation CRM fields
alter table conversations drop constraint if exists conversations_status_check;
alter table conversations
  add constraint conversations_status_check
  check (status in (
    'open','pending','assigned','resolved','bot','human','closed'
  ));

alter table conversations add column if not exists assigned_to_user_id uuid
  references portal_users(id) on delete set null;
alter table conversations add column if not exists lead_id uuid
  references leads(id) on delete set null;
alter table conversations add column if not exists labels text[] default '{}';
alter table conversations add column if not exists follow_up_required boolean not null default false;
alter table conversations add column if not exists inbox_status text
  check (inbox_status is null or inbox_status in ('open','pending','assigned','resolved'));

-- Message delivery + attachments metadata
alter table conversation_messages drop constraint if exists conversation_messages_direction_check;
alter table conversation_messages
  add constraint conversation_messages_direction_check
  check (direction in ('inbound','outbound','note'));

alter table conversation_messages add column if not exists delivery_status text
  default 'pending'
  check (delivery_status in (
    'pending','queued','sent','delivered','read','failed','demo_simulated'
  ));
alter table conversation_messages add column if not exists provider_message_id text;
alter table conversation_messages add column if not exists error_message text;
alter table conversation_messages add column if not exists attachment_url text;
alter table conversation_messages add column if not exists attachment_type text;
alter table conversation_messages add column if not exists retry_count int not null default 0;

create index if not exists conversations_account_assigned_idx
  on conversations(account_id, assigned_to_user_id);
create index if not exists conversation_messages_delivery_idx
  on conversation_messages(account_id, delivery_status, created_at desc);

-- Automation engine jobs (DB-backed, no Redis/BullMQ required)
create table if not exists automation_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  rule_id uuid references automation_rules(id) on delete set null,
  trigger_key text not null,
  lead_id uuid references leads(id) on delete set null,
  conversation_id uuid references conversations(id) on delete set null,
  visit_id uuid references visits(id) on delete set null,
  dedupe_key text,
  status text not null default 'queued'
    check (status in ('queued','processing','completed','failed','cancelled','skipped')),
  attempts int not null default 0,
  max_attempts int not null default 3,
  demo boolean not null default true,
  payload jsonb not null default '{}'::jsonb,
  result_meta jsonb not null default '{}'::jsonb,
  last_error text,
  available_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists automation_jobs_dedupe_uidx
  on automation_jobs(account_id, dedupe_key)
  where dedupe_key is not null and status in ('queued','processing','completed');

create index if not exists automation_jobs_poll_idx
  on automation_jobs(status, available_at, created_at);

-- Opt-outs for WhatsApp
create table if not exists wa_opt_outs (
  account_id uuid not null references accounts(id) on delete cascade,
  wa_id text not null,
  reason text,
  created_at timestamptz not null default now(),
  primary key (account_id, wa_id)
);

-- Lead consent helper column if missing
alter table leads add column if not exists whatsapp_consent boolean;

-- Visit automation fields
alter table visits add column if not exists reminder_sent_at timestamptz;
alter table visits add column if not exists confirmation_sent_at timestamptz;
alter table visits add column if not exists feedback text;
alter table visits add column if not exists assigned_agent_id uuid
  references portal_users(id) on delete set null;

-- Approved WA templates catalog (Meta-approved names stored; body is preview only)
create table if not exists wa_message_templates (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  language text not null default 'en',
  category text not null default 'utility',
  status text not null default 'draft'
    check (status in ('draft','pending_approval','approved','rejected','demo')),
  body_preview text,
  variables jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, name, language)
);

-- Allow honest demo audience status (never pretend Meta delivered)
alter table campaign_audience drop constraint if exists campaign_audience_status_check;
alter table campaign_audience
  add constraint campaign_audience_status_check
  check (status in ('pending','queued','sent','failed','skipped','demo_simulated'));
