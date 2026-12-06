-- Meta WhatsApp template catalog sync + routing uniqueness
-- Additive only.

alter table wa_message_templates
  add column if not exists meta_template_id text;

alter table wa_message_templates
  add column if not exists components jsonb not null default '[]'::jsonb;

alter table wa_message_templates
  add column if not exists rejected_reason text;

alter table wa_message_templates
  add column if not exists synced_at timestamptz;

-- Align status values with Meta (pending ≈ pending_approval)
alter table wa_message_templates drop constraint if exists wa_message_templates_status_check;
alter table wa_message_templates
  add constraint wa_message_templates_status_check
  check (status in ('draft','pending','pending_approval','approved','rejected','demo'));

create index if not exists wa_message_templates_account_status_idx
  on wa_message_templates (account_id, status);

create index if not exists wa_message_templates_meta_id_idx
  on wa_message_templates (account_id, meta_template_id)
  where meta_template_id is not null;

-- Live phone_number_id uniqueness (demo seeds may share placeholder ids)
create unique index if not exists account_wa_live_phone_number_id_uidx
  on account_wa (phone_number_id)
  where mode = 'live'
    and phone_number_id is not null
    and length(trim(phone_number_id)) > 0;

create index if not exists account_wa_phone_number_id_idx
  on account_wa (phone_number_id)
  where phone_number_id is not null;

create index if not exists wa_credentials_phone_number_id_idx
  on wa_credentials (phone_number_id)
  where phone_number_id is not null;

create index if not exists account_wa_waba_id_idx
  on account_wa (waba_id)
  where waba_id is not null;

create index if not exists wa_credentials_waba_id_idx
  on wa_credentials (waba_id)
  where waba_id is not null;

-- Track last template sync on connection row
alter table account_wa
  add column if not exists templates_synced_at timestamptz;

alter table account_wa
  add column if not exists last_wa_error text;
