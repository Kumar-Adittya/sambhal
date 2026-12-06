-- Mirror of migrations/027_object_storage_attachments.sql
alter table inbox_attachments
  add column if not exists storage_driver text;

alter table inbox_attachments
  add column if not exists storage_key text;

alter table inbox_attachments
  alter column content_base64 drop not null;

create index if not exists inbox_attachments_storage_key_idx
  on inbox_attachments (account_id, storage_key)
  where storage_key is not null;

create table if not exists worker_leases (
  lease_name text primary key,
  holder_id text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  last_result jsonb not null default '{}'::jsonb
);
