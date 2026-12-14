-- In-app notifications for agents (chat/lead assignment, routing events).
create table if not exists portal_notifications (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  user_id uuid not null references portal_users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  href text,
  meta jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists portal_notifications_user_unread_idx
  on portal_notifications (user_id, created_at desc)
  where read_at is null;

create index if not exists portal_notifications_user_idx
  on portal_notifications (user_id, created_at desc);

create index if not exists portal_notifications_account_idx
  on portal_notifications (account_id, created_at desc);
