-- Phase 1 hardening: durable Super Admin suspension (independent of connection_status).
-- Additive only. Does not drop or rename existing columns.
-- reauth_required_at remains independent (migration 030).

alter table account_wa
  add column if not exists suspended_by_admin boolean not null default false;

alter table account_wa
  add column if not exists suspended_at timestamptz;

alter table account_wa
  add column if not exists suspended_by uuid references portal_users(id) on delete set null;

create index if not exists account_wa_suspended_by_admin_idx
  on account_wa (suspended_by_admin)
  where suspended_by_admin = true;
