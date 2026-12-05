-- Communications production hardening: delivery/billing states, pricing lifecycle,
-- wallet top-up payments. Additive; safe to re-run with IF NOT EXISTS / guarded alters.

alter table campaign_messages
  add column if not exists delivery_state text;

alter table campaign_messages
  add column if not exists billing_state text;

update campaign_messages
set delivery_state = case
  when simulated then 'simulated'
  when status = 'delivered' then 'delivered'
  when status = 'failed' then 'failed'
  when status = 'reconcile' then 'unknown'
  when status in ('accepted', 'sent') then 'accepted'
  when status = 'calling' then 'processing'
  when status = 'reserved' then 'queued'
  else coalesce(delivery_state, status)
end
where delivery_state is null;

update campaign_messages
set billing_state = case
  when simulated then 'not_billable'
  when status in ('accepted', 'delivered', 'sent') then 'settled'
  when status = 'reconcile' then 'pending_reconciliation'
  when status = 'failed' then 'released'
  when status in ('reserved', 'calling') then 'reserved'
  else coalesce(billing_state, 'not_billable')
end
where billing_state is null;

alter table campaign_messages
  alter column delivery_state set default 'queued';

alter table campaign_messages
  alter column billing_state set default 'not_billable';

alter table provider_pricing
  add column if not exists status text;

alter table provider_pricing
  add column if not exists vendor_cost_paise bigint;

alter table provider_pricing
  add column if not exists verified_at timestamptz;

alter table provider_pricing
  add column if not exists verified_by text;

alter table provider_pricing
  add column if not exists verification_source text;

alter table provider_pricing
  add column if not exists effective_to timestamptz;

-- Existing seed rows stay draft until an admin promotes them.
update provider_pricing
set status = 'draft'
where status is null;

alter table provider_pricing
  alter column status set default 'draft';

create table if not exists communication_wallet_payments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  currency text not null default 'INR',
  status text not null default 'created'
    check (status in ('created', 'pending', 'paid', 'failed', 'refunded')),
  razorpay_order_id text,
  razorpay_payment_id text,
  razorpay_signature text,
  idempotency_key text not null,
  receipt text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, idempotency_key)
);

create unique index if not exists communication_wallet_payments_order_uniq
  on communication_wallet_payments (razorpay_order_id)
  where razorpay_order_id is not null;

create unique index if not exists communication_wallet_payments_payment_uniq
  on communication_wallet_payments (razorpay_payment_id)
  where razorpay_payment_id is not null;

create table if not exists whatsapp_oauth_states (
  state text primary key,
  account_id uuid not null references accounts(id) on delete cascade,
  created_by uuid references portal_users(id) on delete set null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_oauth_states_account_idx
  on whatsapp_oauth_states (account_id, created_at desc);
