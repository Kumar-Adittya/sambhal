-- WhatsApp live certification evidence ledger (immutable audit rows).
-- Additive only. Dealer APIs must never UPDATE/DELETE these rows.

create table if not exists wa_certification_evidence (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references accounts(id) on delete cascade,
  waba_id text,
  phone_number_id text,
  environment text not null
    check (environment in ('staging', 'production', 'development', 'test', 'unknown')),
  event_type text not null
    check (event_type in (
      'meta_probe',
      'webhook_verify',
      'outbound_template',
      'outbound_message',
      'inbound_message',
      'delivery_status',
      'template_sync'
    )),
  -- Only true for real Meta Graph/webhook traffic in the intended environment.
  -- Demo, mock, fixture, and simulated paths must remain false.
  qualifies_as_live boolean not null default false,
  source text not null
    check (source in ('meta_graph', 'meta_webhook', 'system')),
  provider_message_id_sanitized text,
  status text,
  detail jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  recorded_by text not null default 'system'
);

create index if not exists wa_certification_evidence_account_idx
  on wa_certification_evidence (account_id, occurred_at desc);

create index if not exists wa_certification_evidence_env_live_idx
  on wa_certification_evidence (environment, qualifies_as_live, event_type, occurred_at desc);

create index if not exists wa_certification_evidence_waba_idx
  on wa_certification_evidence (waba_id, occurred_at desc)
  where waba_id is not null;
