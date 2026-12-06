-- Mirror of migrations/035_billing_pricing_wallet_completion.sql
-- Phase 10: Billing / pricing / wallet completion (additive, idempotent).
-- - WhatsApp template category pricing seeds (utility / marketing / authentication)
-- - Tenant pricing overrides
-- - Wallet refund type + pricing_id audit on transactions/usage
-- - Soft credit policy flag (default: no negative balance)
-- Do NOT treat seed paise as live Meta/MSG91/SES/Exotel authoritative rates.

-- ---------------------------------------------------------------------------
-- Expand provider_pricing categories for WhatsApp Meta template classes
-- ---------------------------------------------------------------------------
-- Existing rows keep category='template' as a legacy catch-all fallback.

insert into provider_pricing (
  channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label, status
)
select 'whatsapp', 'utility', 'IN', 40, 10, 1800, 'message', 'draft'
where not exists (
  select 1 from provider_pricing
  where channel = 'whatsapp' and category = 'utility' and destination = 'IN'
);

insert into provider_pricing (
  channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label, status
)
select 'whatsapp', 'marketing', 'IN', 80, 20, 1800, 'message', 'draft'
where not exists (
  select 1 from provider_pricing
  where channel = 'whatsapp' and category = 'marketing' and destination = 'IN'
);

insert into provider_pricing (
  channel, category, destination, provider_paise, markup_paise, tax_bps, unit_label, status
)
select 'whatsapp', 'authentication', 'IN', 35, 10, 1800, 'message', 'draft'
where not exists (
  select 1 from provider_pricing
  where channel = 'whatsapp' and category = 'authentication' and destination = 'IN'
);

-- ---------------------------------------------------------------------------
-- Tenant-specific pricing overrides (optional; falls back to global rows)
-- ---------------------------------------------------------------------------
create table if not exists account_provider_pricing (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  channel text not null,
  category text not null,
  destination text not null default 'IN',
  provider_paise bigint not null check (provider_paise >= 0),
  markup_paise bigint not null check (markup_paise >= 0),
  tax_bps int not null default 1800 check (tax_bps >= 0),
  unit_label text not null default 'message',
  status text not null default 'draft'
    check (status in ('draft', 'verified', 'active', 'expired')),
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, channel, category, destination, effective_from)
);

create index if not exists account_provider_pricing_lookup_idx
  on account_provider_pricing (account_id, channel, category, destination, status);

-- ---------------------------------------------------------------------------
-- Wallet: refund type + optional pricing version reference
-- ---------------------------------------------------------------------------
alter table wallet_transactions drop constraint if exists wallet_transactions_type_check;
alter table wallet_transactions
  add constraint wallet_transactions_type_check
  check (type in ('credit', 'reserve', 'release', 'adjustment', 'refund'));

alter table wallet_transactions
  add column if not exists pricing_id uuid;

alter table wallet_transactions
  add column if not exists meta jsonb not null default '{}'::jsonb;

create index if not exists wallet_transactions_pricing_id_idx
  on wallet_transactions (pricing_id)
  where pricing_id is not null;

-- Soft credit policy: allow_negative_balance defaults false (check remains >= 0).
alter table communication_wallets
  add column if not exists allow_negative_balance boolean not null default false;

alter table communication_wallets
  add column if not exists credit_limit_paise bigint not null default 0
    check (credit_limit_paise >= 0);

-- ---------------------------------------------------------------------------
-- Usage ledger: ensure pricing_id + margin fields for reporting
-- ---------------------------------------------------------------------------
alter table communication_usage
  add column if not exists pricing_category text;

alter table communication_usage
  add column if not exists destination text;

-- ---------------------------------------------------------------------------
-- Inbox outbound billing policy flag (documented; default off)
-- ---------------------------------------------------------------------------
-- Runtime reads WHATSAPP_INBOX_WALLET_DEBIT=1 to debit wallet on inbox live sends.
comment on table communication_wallets is
  'Dealer communications credit wallet. Negative balances only when allow_negative_balance=true within credit_limit_paise.';
