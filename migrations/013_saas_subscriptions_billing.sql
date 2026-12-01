-- Phase 7: SaaS subscriptions, billing, entitlements (additive)

create table if not exists subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  price_inr_monthly numeric(12,2) not null default 0,
  price_inr_yearly numeric(12,2) not null default 0,
  currency text not null default 'INR',
  sort_order int not null default 0,
  active boolean not null default true,
  is_public boolean not null default true,
  is_custom boolean not null default false,
  razorpay_plan_id_monthly text,
  razorpay_plan_id_yearly text,
  trial_days int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists plan_features (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references subscription_plans(id) on delete cascade,
  feature_key text not null,
  feature_value text not null,
  value_type text not null default 'number'
    check (value_type in ('number','boolean','string')),
  created_at timestamptz not null default now(),
  unique (plan_id, feature_key)
);

create table if not exists billing_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  percent_off numeric(5,2),
  amount_off_inr numeric(12,2),
  active boolean not null default true,
  max_redemptions int,
  redemption_count int not null default 0,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (percent_off is not null and percent_off > 0 and percent_off <= 100)
    or (amount_off_inr is not null and amount_off_inr > 0)
  )
);

create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  plan_id uuid not null references subscription_plans(id),
  status text not null default 'trialing'
    check (status in (
      'trialing','pending','active','past_due','cancelled','expired','paused'
    )),
  billing_cycle text not null default 'monthly'
    check (billing_cycle in ('monthly','yearly')),
  quantity int not null default 1,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz,
  razorpay_subscription_id text,
  razorpay_customer_id text,
  coupon_id uuid references billing_coupons(id) on delete set null,
  demo boolean not null default false,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One active-like subscription per account; pending checkouts may coexist until paid
create unique index if not exists subscriptions_one_open_uidx
  on subscriptions(account_id)
  where status in ('trialing','active','past_due','paused');

create index if not exists subscriptions_status_idx
  on subscriptions(status, current_period_end);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  subscription_id uuid references subscriptions(id) on delete set null,
  plan_id uuid references subscription_plans(id) on delete set null,
  amount_inr numeric(12,2) not null,
  currency text not null default 'INR',
  status text not null default 'created'
    check (status in (
      'created','pending','authorized','captured','failed','refunded','partially_refunded'
    )),
  provider text not null default 'razorpay',
  razorpay_order_id text,
  razorpay_payment_id text,
  razorpay_signature text,
  verification_token text,
  idempotency_key text,
  failure_reason text,
  refund_status text,
  demo boolean not null default false,
  meta jsonb not null default '{}'::jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists payments_idempotency_uidx
  on payments(account_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists payments_razorpay_payment_uidx
  on payments(razorpay_payment_id)
  where razorpay_payment_id is not null;

create index if not exists payments_order_idx on payments(razorpay_order_id);

create table if not exists invoices (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  subscription_id uuid references subscriptions(id) on delete set null,
  payment_id uuid references payments(id) on delete set null,
  invoice_number text not null,
  amount_inr numeric(12,2) not null,
  tax_inr numeric(12,2) not null default 0,
  currency text not null default 'INR',
  status text not null default 'draft'
    check (status in ('draft','issued','paid','void','refunded')),
  period_start timestamptz,
  period_end timestamptz,
  issued_at timestamptz,
  pdf_html text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (account_id, invoice_number)
);

create table if not exists billing_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  provider_event_id text,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed boolean not null default false,
  processing_error text,
  created_at timestamptz not null default now()
);

create unique index if not exists billing_events_provider_uidx
  on billing_events(provider_event_id)
  where provider_event_id is not null;

create table if not exists usage_records (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  metric_key text not null,
  period_ym text not null,
  quantity int not null default 0,
  updated_at timestamptz not null default now(),
  unique (account_id, metric_key, period_ym)
);

alter table accounts add column if not exists billing_email text;
alter table accounts add column if not exists state text;
alter table accounts add column if not exists suspended_reason text;
alter table accounts add column if not exists subscription_status text;

alter table dealer_profiles add column if not exists state text;
alter table dealer_profiles add column if not exists logo_url text;

-- Extend account status for billing lifecycle without breaking existing values
alter table accounts drop constraint if exists accounts_status_check;
alter table accounts
  add constraint accounts_status_check
  check (status in ('onboarding','active','suspended','demo','past_due','cancelled'));
