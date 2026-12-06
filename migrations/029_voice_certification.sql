-- Voice staging certification + compliance decision audit.

create table if not exists voice_compliance_decisions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  campaign_id uuid,
  recipient_id uuid,
  lead_id uuid,
  phone_fingerprint text not null,
  eligible boolean not null,
  reason text,
  detail jsonb not null default '{}'::jsonb,
  consent_source text,
  checks jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists voice_compliance_decisions_account_idx
  on voice_compliance_decisions (account_id, created_at desc);
create index if not exists voice_compliance_decisions_campaign_idx
  on voice_compliance_decisions (campaign_id, created_at desc)
  where campaign_id is not null;

create table if not exists voice_certification_evidence (
  id uuid primary key default gen_random_uuid(),
  evidence_key text not null unique,
  category text not null
    check (category in (
      'automated_test', 'provider_health', 'webhook', 'staging_call',
      'compliance', 'wallet', 'operator_note'
    )),
  status text not null
    check (status in (
      'IMPLEMENTED', 'AUTOMATED_TESTED', 'PROVIDER_SANDBOX_VERIFIED',
      'STAGING_LIVE_VERIFIED', 'PRODUCTION_READY', 'BLOCKED', 'PASS', 'FAIL'
    )),
  title text not null,
  detail jsonb not null default '{}'::jsonb,
  simulated boolean not null default true,
  provider_id text,
  recorded_by text,
  created_at timestamptz not null default now()
);

create index if not exists voice_certification_evidence_created_idx
  on voice_certification_evidence (created_at desc);

-- Optional fingerprint on calls for frequency/idempotency without storing full MSISDN in clear audit paths.
alter table voice_calls add column if not exists phone_fingerprint text;
create index if not exists voice_calls_phone_fingerprint_idx
  on voice_calls (account_id, phone_fingerprint, created_at desc)
  where phone_fingerprint is not null;

create unique index if not exists voice_usage_records_call_uidx
  on voice_usage_records (call_id)
  where call_id is not null;
