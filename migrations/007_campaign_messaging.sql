-- Campaign messaging: WhatsApp / Email / SMS templates, schedule, audience

create table if not exists campaign_message_templates (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  channel text not null check (channel in ('whatsapp', 'email', 'sms')),
  name text not null,
  subject text,
  body text not null,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists campaign_message_templates_account_channel_idx
  on campaign_message_templates (account_id, channel);

alter table marketing_campaigns
  add column if not exists channel text;

alter table marketing_campaigns
  add column if not exists template_id uuid references campaign_message_templates(id) on delete set null;

alter table marketing_campaigns
  add column if not exists status text not null default 'draft';

alter table marketing_campaigns
  drop constraint if exists marketing_campaigns_status_check;

alter table marketing_campaigns
  add constraint marketing_campaigns_status_check
  check (status in ('draft', 'scheduled', 'sending', 'sent', 'cancelled', 'failed'));

alter table marketing_campaigns
  add column if not exists scheduled_at timestamptz;

alter table marketing_campaigns
  add column if not exists started_at timestamptz;

alter table marketing_campaigns
  add column if not exists completed_at timestamptz;

alter table marketing_campaigns
  add column if not exists message_subject text;

alter table marketing_campaigns
  add column if not exists message_body text;

alter table marketing_campaigns
  add column if not exists audience_source text;

alter table marketing_campaigns
  drop constraint if exists marketing_campaigns_audience_source_check;

alter table marketing_campaigns
  add constraint marketing_campaigns_audience_source_check
  check (audience_source is null or audience_source in ('system_leads', 'import', 'mixed'));

alter table marketing_campaigns
  add column if not exists audience_count int not null default 0;

alter table marketing_campaigns
  add column if not exists sent_count int not null default 0;

alter table marketing_campaigns
  add column if not exists failed_count int not null default 0;

alter table marketing_campaigns
  add column if not exists skip_no_consent boolean not null default true;

-- Backfill channel for attribution-only campaigns
update marketing_campaigns set channel = 'attribution' where channel is null;

alter table marketing_campaigns
  drop constraint if exists marketing_campaigns_channel_check;

alter table marketing_campaigns
  add constraint marketing_campaigns_channel_check
  check (channel in ('whatsapp', 'email', 'sms', 'attribution'));

create table if not exists campaign_audience (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid not null references marketing_campaigns(id) on delete cascade,
  lead_id uuid references leads(id) on delete set null,
  name text,
  phone text,
  email text,
  status text not null default 'pending'
    check (status in ('pending', 'queued', 'sent', 'failed', 'skipped')),
  skip_reason text,
  error_detail text,
  sent_at timestamptz,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists campaign_audience_campaign_idx
  on campaign_audience (campaign_id, status);
