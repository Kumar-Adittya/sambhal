-- Communication platform: wallet ledger, versioned pricing, dispatch records.
-- Contacts remain in leads. WhatsApp credentials remain in wa_credentials.
-- Prices below are editable seed rows, not application constants.

alter table leads add column if not exists sms_consent boolean;
alter table leads add column if not exists email_consent boolean;

alter table marketing_campaigns add column if not exists options jsonb not null default '{}'::jsonb;
alter table marketing_campaigns add column if not exists estimated_cost_paise bigint not null default 0;
alter table marketing_campaigns add column if not exists actual_cost_paise bigint not null default 0;

alter table marketing_campaigns drop constraint if exists marketing_campaigns_status_check;
alter table marketing_campaigns
  add constraint marketing_campaigns_status_check
  check (status in ('draft', 'scheduled', 'sending', 'sent', 'cancelled', 'failed', 'paused'));

alter table consent_records drop constraint if exists consent_records_channel_check;
alter table consent_records
  add constraint consent_records_channel_check
  check (channel in (
    'website', 'whatsapp', 'meta_ads', 'phone', 'email', 'portal', 'manual', 'other', 'sms'
  ));

create table if not exists communication_providers (
  id text primary key,
  display_name text not null,
  ownership text not null check (ownership in ('central', 'dealer'))
);

insert into communication_providers (id, display_name, ownership)
values
  ('msg91', 'MSG91', 'central'),
  ('amazon_ses', 'Amazon SES', 'central'),
  ('meta_whatsapp', 'Meta WhatsApp Cloud API', 'dealer')
on conflict (id) do nothing;

create table if not exists provider_accounts (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references communication_providers(id),
  account_id uuid references accounts(id) on delete cascade,
  status text not null default 'not_configured',
  public_config jsonb not null default '{}'::jsonb,
  secret_ref text,
  created_at timestamptz not null default now()
);

create table if not exists tenant_channels (
  account_id uuid not null references accounts(id) on delete cascade,
  channel text not null check (channel in ('sms', 'email', 'whatsapp')),
  status text not null default 'not_configured',
  updated_at timestamptz not null default now(),
  primary key (account_id, channel)
);

create table if not exists provider_pricing (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('sms', 'email', 'whatsapp')),
  category text not null,
  destination text not null default 'IN',
  provider_paise bigint not null check (provider_paise >= 0),
  markup_paise bigint not null check (markup_paise >= 0),
  tax_bps int not null check (tax_bps >= 0 and tax_bps <= 10000),
  unit_label text not null,
  effective_from timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists provider_pricing_lookup_idx
  on provider_pricing (channel, category, destination, effective_from desc);

insert into provider_pricing (
  channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label
)
select 'sms', 'promotional', 'IN', 15, 5, 1800, 'segment'
where not exists (
  select 1 from provider_pricing
  where channel = 'sms' and category = 'promotional' and destination = 'IN'
);

insert into provider_pricing (
  channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label
)
select 'email', 'transactional', 'IN', 20, 5, 1800, 'message'
where not exists (
  select 1 from provider_pricing
  where channel = 'email' and category = 'transactional' and destination = 'IN'
);

insert into provider_pricing (
  channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label
)
select 'whatsapp', 'template', 'IN', 50, 10, 1800, 'message'
where not exists (
  select 1 from provider_pricing
  where channel = 'whatsapp' and category = 'template' and destination = 'IN'
);

create table if not exists communication_wallets (
  account_id uuid primary key references accounts(id) on delete cascade,
  balance_paise bigint not null default 0 check (balance_paise >= 0),
  low_balance_paise bigint not null default 10000,
  updated_at timestamptz not null default now()
);

create table if not exists wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  type text not null check (type in ('credit', 'reserve', 'release', 'adjustment')),
  amount_paise bigint not null check (amount_paise <> 0),
  balance_after_paise bigint not null check (balance_after_paise >= 0),
  idempotency_key text not null,
  campaign_id uuid references marketing_campaigns(id) on delete set null,
  reason text not null,
  actor_user_id uuid references portal_users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (account_id, idempotency_key)
);

create index if not exists wallet_transactions_account_idx
  on wallet_transactions (account_id, created_at desc);

create table if not exists campaign_messages (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid not null references marketing_campaigns(id) on delete cascade,
  audience_id uuid references campaign_audience(id) on delete set null,
  channel text not null check (channel in ('sms', 'email', 'whatsapp')),
  idempotency_key text not null,
  provider text not null,
  provider_message_id text,
  status text not null,
  simulated boolean not null default false,
  cost_paise bigint not null default 0,
  units int not null default 1,
  error_detail text,
  open_count int not null default 0,
  click_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, idempotency_key)
);

create index if not exists campaign_messages_provider_idx
  on campaign_messages (provider, provider_message_id);

create index if not exists campaign_messages_campaign_idx
  on campaign_messages (account_id, campaign_id, status);

-- Subscription usage_records already stores plan metrics. Communication charges
-- use a separate ledger so the two billing models do not overwrite each other.
create table if not exists communication_usage (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid references marketing_campaigns(id) on delete set null,
  message_id uuid references campaign_messages(id) on delete set null,
  channel text not null,
  units int not null,
  provider_paise bigint not null,
  markup_paise bigint not null,
  tax_paise bigint not null,
  total_paise bigint not null,
  pricing_id uuid references provider_pricing(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists communication_usage_account_idx
  on communication_usage (account_id, created_at desc);

create table if not exists message_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  provider text not null,
  external_event_id text not null,
  message_id uuid references campaign_messages(id) on delete set null,
  event_status text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (provider, external_event_id)
);

create table if not exists suppression_list (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  channel text not null check (channel in ('sms', 'email', 'whatsapp')),
  address text not null,
  reason text,
  created_at timestamptz not null default now(),
  unique (account_id, channel, address)
);

create table if not exists audience_segments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  filters jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audience_segments_account_idx
  on audience_segments (account_id, created_at desc);

-- Remove duplicate audience rows before unique indexes. Keeps the oldest row.
delete from campaign_audience a
using campaign_audience b
where a.campaign_id = b.campaign_id
  and a.lead_id is not null
  and a.lead_id = b.lead_id
  and a.created_at > b.created_at;

delete from campaign_audience a
using campaign_audience b
where a.campaign_id = b.campaign_id
  and a.phone is not null and a.phone <> ''
  and a.phone = b.phone
  and a.created_at > b.created_at;

create unique index if not exists campaign_audience_lead_uniq
  on campaign_audience (campaign_id, lead_id)
  where lead_id is not null;

create unique index if not exists campaign_audience_phone_uniq
  on campaign_audience (campaign_id, phone)
  where phone is not null and phone <> '';
