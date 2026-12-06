-- Mirror of migrations/031_wa_admin_suspension.sql

alter table account_wa
  add column if not exists suspended_by_admin boolean not null default false;

alter table account_wa
  add column if not exists suspended_at timestamptz;

alter table account_wa
  add column if not exists suspended_by uuid references portal_users(id) on delete set null;

create index if not exists account_wa_suspended_by_admin_idx
  on account_wa (suspended_by_admin)
  where suspended_by_admin = true;
