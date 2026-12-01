-- Phase 9: Manual subscription management & custom tenant feature entitlements (additive)

-- ---------------------------------------------------------------------------
-- 1. Expand subscription statuses (keep existing values)
-- ---------------------------------------------------------------------------
alter table subscriptions drop constraint if exists subscriptions_status_check;
alter table subscriptions add constraint subscriptions_status_check
  check (status in (
    'trialing','pending','active','past_due','cancelled','expired','paused','suspended'
  ));

-- Suspended counts as the open subscription for the account (no parallel active).
drop index if exists subscriptions_one_open_uidx;
create unique index if not exists subscriptions_one_open_uidx
  on subscriptions(account_id)
  where status in ('trialing','active','past_due','paused','suspended');

-- ---------------------------------------------------------------------------
-- 2. Dealer subscription requests (never auto-activate features)
-- ---------------------------------------------------------------------------
create table if not exists subscription_requests (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  requested_plan_code text not null,
  current_plan_code text,
  request_type text not null default 'upgrade'
    check (request_type in ('new','upgrade','downgrade','renew','extend')),
  billing_cycle text not null default 'monthly'
    check (billing_cycle in ('monthly','yearly')),
  status text not null default 'pending'
    check (status in ('pending','under_review','approved','rejected','cancelled')),
  payment_reference text,
  payment_method_hint text
    check (payment_method_hint is null or payment_method_hint in (
      'upi','bank_transfer','cash','other'
    )),
  dealer_notes text,
  admin_remarks text,
  amount_quoted_inr numeric(12,2),
  starts_at timestamptz,
  expires_at timestamptz,
  approved_subscription_id uuid references subscriptions(id) on delete set null,
  reviewed_by uuid references portal_users(id) on delete set null,
  reviewed_at timestamptz,
  created_by uuid references portal_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists subscription_requests_account_idx
  on subscription_requests(account_id, created_at desc);
create index if not exists subscription_requests_status_idx
  on subscription_requests(status, created_at desc);

-- At most one open request per account
create unique index if not exists subscription_requests_one_open_uidx
  on subscription_requests(account_id)
  where status in ('pending','under_review');

-- ---------------------------------------------------------------------------
-- 3. Manual payment verification (Super Admin only; never fabricated)
-- ---------------------------------------------------------------------------
create table if not exists manual_payment_records (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  subscription_request_id uuid references subscription_requests(id) on delete set null,
  subscription_id uuid references subscriptions(id) on delete set null,
  amount_inr numeric(12,2) not null,
  currency text not null default 'INR',
  payment_method text not null
    check (payment_method in ('upi','bank_transfer','cash','other')),
  transaction_reference text,
  payment_date date,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','verified','rejected')),
  verified_by uuid references portal_users(id) on delete set null,
  verified_at timestamptz,
  internal_remarks text,
  created_by uuid references portal_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists manual_payment_records_account_idx
  on manual_payment_records(account_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. Tenant feature overrides — temporary access + inherit mode
-- ---------------------------------------------------------------------------
alter table account_feature_overrides
  add column if not exists expires_at timestamptz;
alter table account_feature_overrides
  add column if not exists updated_at timestamptz not null default now();

-- ---------------------------------------------------------------------------
-- 5. Feature access history — previous/new values + more actions
-- ---------------------------------------------------------------------------
alter table feature_access_history drop constraint if exists feature_access_history_action_check;
alter table feature_access_history add constraint feature_access_history_action_check
  check (action in (
    'enabled','disabled','limit_changed','access_denied','upgrade_prompt',
    'reset_to_default','temporary_grant','expired','inherited'
  ));
alter table feature_access_history
  add column if not exists previous_value jsonb;
alter table feature_access_history
  add column if not exists new_value jsonb;
alter table feature_access_history
  add column if not exists reason text;

-- ---------------------------------------------------------------------------
-- 6. Unified subscription / entitlement audit log (admin-writable only)
-- ---------------------------------------------------------------------------
create table if not exists subscription_audit_logs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  actor_user_id uuid references portal_users(id) on delete set null,
  action text not null,
  entity_type text not null
    check (entity_type in (
      'subscription_request','manual_payment','subscription',
      'feature_override','plan','account'
    )),
  entity_id uuid,
  previous_value jsonb not null default '{}'::jsonb,
  new_value jsonb not null default '{}'::jsonb,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists subscription_audit_logs_account_idx
  on subscription_audit_logs(account_id, created_at desc);
create index if not exists subscription_audit_logs_action_idx
  on subscription_audit_logs(action, created_at desc);
