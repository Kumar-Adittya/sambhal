-- Object storage metadata for inbox attachments (local / S3).
-- content_base64 remains for legacy rows; new uploads prefer storage_key.

alter table inbox_attachments
  add column if not exists storage_driver text;

alter table inbox_attachments
  add column if not exists storage_key text;

alter table inbox_attachments
  alter column content_base64 drop not null;

create index if not exists inbox_attachments_storage_key_idx
  on inbox_attachments (account_id, storage_key)
  where storage_key is not null;

-- Dispatch worker lease to prevent overlapping cron runs
create table if not exists worker_leases (
  lease_name text primary key,
  holder_id text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  last_result jsonb not null default '{}'::jsonb
);
