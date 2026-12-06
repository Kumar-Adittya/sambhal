-- Mirror of migrations/034_wa_gateway_templates_webhooks.sql
-- Phase 5–9: gateway / campaign Meta template bridge / webhook ledger hardening.
-- Additive and idempotent. Does not drop legacy 1:1 uniqueness.
-- Apply after 032 + 033. Do not run against production without explicit authorization.

-- ---------------------------------------------------------------------------
-- Conversations: optional line / connection binding for multi-phone inbox
-- ---------------------------------------------------------------------------
alter table conversations
  add column if not exists wa_connection_id uuid;

alter table conversations
  add column if not exists wa_phone_number_id text;

create index if not exists conversations_wa_connection_id_idx
  on conversations (account_id, wa_connection_id)
  where wa_connection_id is not null;

create index if not exists conversations_wa_phone_number_id_idx
  on conversations (account_id, wa_phone_number_id)
  where wa_phone_number_id is not null;

-- ---------------------------------------------------------------------------
-- Campaign ↔ Meta template mapping (keeps campaign_message_templates distinct)
-- ---------------------------------------------------------------------------
alter table campaign_message_templates
  add column if not exists meta_template_name text;

alter table campaign_message_templates
  add column if not exists meta_template_language text;

alter table campaign_message_templates
  add column if not exists wa_connection_id uuid;

create index if not exists campaign_message_templates_meta_name_idx
  on campaign_message_templates (account_id, meta_template_name, meta_template_language)
  where meta_template_name is not null;

alter table marketing_campaigns
  add column if not exists wa_connection_id uuid;

alter table marketing_campaigns
  add column if not exists wa_phone_number_id text;

alter table marketing_campaigns
  add column if not exists meta_template_name text;

alter table marketing_campaigns
  add column if not exists meta_template_language text;

create index if not exists marketing_campaigns_wa_connection_idx
  on marketing_campaigns (account_id, wa_connection_id)
  where wa_connection_id is not null;

-- ---------------------------------------------------------------------------
-- wa_message_templates: paused / disabled (Meta-aligned; never fabricate approval)
-- ---------------------------------------------------------------------------
alter table wa_message_templates drop constraint if exists wa_message_templates_status_check;
alter table wa_message_templates
  add constraint wa_message_templates_status_check
  check (status in (
    'draft', 'pending', 'pending_approval', 'approved',
    'rejected', 'paused', 'disabled', 'demo'
  ));

alter table wa_message_templates
  add column if not exists connection_id uuid;

create index if not exists wa_message_templates_connection_idx
  on wa_message_templates (account_id, connection_id)
  where connection_id is not null;

-- ---------------------------------------------------------------------------
-- Webhook event ledger: dedup + retry / dead-letter statuses
-- ---------------------------------------------------------------------------
alter table wa_webhook_events drop constraint if exists wa_webhook_events_status_check;
alter table wa_webhook_events
  add constraint wa_webhook_events_status_check
  check (status in (
    'received', 'processed', 'ignored', 'error', 'retrying', 'dead_letter'
  ));

alter table wa_webhook_events
  add column if not exists attempt_count int not null default 0;

alter table wa_webhook_events
  add column if not exists last_error text;

alter table wa_webhook_events
  add column if not exists waba_id text;

-- Stable provider event id uniqueness for idempotent ingest (nulls allowed).
create unique index if not exists wa_webhook_events_provider_event_uidx
  on wa_webhook_events (provider_event_id)
  where provider_event_id is not null
    and length(trim(provider_event_id)) > 0;

create index if not exists wa_webhook_events_status_created_idx
  on wa_webhook_events (status, created_at desc);

create index if not exists wa_webhook_events_dead_letter_idx
  on wa_webhook_events (created_at desc)
  where status = 'dead_letter';
