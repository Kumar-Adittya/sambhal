-- Inbox functional wiring: audit history, note authorship, secure attachments, indexes

alter table conversation_messages
  add column if not exists created_by_user_id uuid references portal_users(id) on delete set null;

create table if not exists conversation_audit_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  actor_user_id uuid references portal_users(id) on delete set null,
  event_type text not null,
  from_value text,
  to_value text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists conversation_audit_events_conv_idx
  on conversation_audit_events(account_id, conversation_id, created_at desc);

create index if not exists conversation_audit_events_account_idx
  on conversation_audit_events(account_id, created_at desc);

create table if not exists inbox_attachments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  token text not null unique,
  file_name text not null,
  mime_type text not null,
  byte_size int not null,
  content_base64 text not null,
  created_by_user_id uuid references portal_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists inbox_attachments_account_idx
  on inbox_attachments(account_id, created_at desc);

create index if not exists conversations_account_activity_idx
  on conversations(account_id, last_message_at desc nulls last);

create index if not exists conversations_account_inbox_status_idx
  on conversations(account_id, inbox_status);

create index if not exists conversations_account_assigned_activity_idx
  on conversations(account_id, assigned_to_user_id, last_message_at desc nulls last);

create index if not exists conversations_account_unread_idx
  on conversations(account_id, unread_count)
  where unread_count > 0;

create unique index if not exists conversation_messages_provider_uidx
  on conversation_messages(account_id, provider_message_id)
  where provider_message_id is not null;

create index if not exists conversation_messages_conv_created_idx
  on conversation_messages(account_id, conversation_id, created_at asc);

create index if not exists brochures_account_generated_idx
  on brochures(account_id, generated_at desc);

create index if not exists quotations_account_created_idx
  on quotations(account_id, created_at desc);

create index if not exists quotations_account_status_idx
  on quotations(account_id, status);

create index if not exists listings_account_price_idx
  on listings(account_id, price);

create index if not exists listings_account_type_idx
  on listings(account_id, property_type);

create index if not exists listings_account_availability_idx
  on listings(account_id, availability);
