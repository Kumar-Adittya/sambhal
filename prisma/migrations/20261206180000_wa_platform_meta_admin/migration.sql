-- Mirror of migrations/030_wa_platform_meta_admin.sql
-- Phase 1: Super Admin Meta platform config, ops-asserted statuses, audit.
-- Additive only. Does not drop or rename existing columns.

create table if not exists wa_platform_meta_config (
  id smallint primary key default 1 check (id = 1),
  meta_app_id text,
  embedded_signup_config_id text,
  graph_api_version text,
  oauth_redirect_url text,
  webhook_callback_path text not null default '/api/webhooks/whatsapp',
  required_permissions jsonb not null default '[]'::jsonb,
  meta_app_secret_encrypted text,
  whatsapp_app_secret_encrypted text,
  webhook_verify_token_encrypted text,
  meta_app_secret_hint text,
  whatsapp_app_secret_hint text,
  webhook_verify_token_hint text,
  updated_by uuid references portal_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

insert into wa_platform_meta_config (id)
values (1)
on conflict (id) do nothing;

-- Ops-asserted Meta approval flags — never auto-set from env alone.
create table if not exists wa_platform_meta_ops_status (
  id smallint primary key default 1 check (id = 1),
  business_verification text not null default 'BUSINESS_VERIFICATION_PENDING'
    check (business_verification in (
      'BUSINESS_VERIFICATION_PENDING',
      'BUSINESS_VERIFIED'
    )),
  app_review text not null default 'APP_REVIEW_PENDING'
    check (app_review in ('APP_REVIEW_PENDING', 'APP_REVIEW_COMPLETE')),
  access_verification text not null default 'ACCESS_VERIFICATION_PENDING'
    check (access_verification in (
      'ACCESS_VERIFICATION_PENDING',
      'ACCESS_VERIFICATION_COMPLETE'
    )),
  tech_provider_ready boolean not null default false,
  production_enabled boolean not null default false,
  note text,
  updated_by uuid references portal_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

insert into wa_platform_meta_ops_status (id)
values (1)
on conflict (id) do nothing;

create table if not exists wa_platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references portal_users(id) on delete set null,
  action text not null,
  entity_type text not null default 'platform_meta',
  entity_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists wa_platform_audit_logs_created_idx
  on wa_platform_audit_logs (created_at desc);

create index if not exists wa_platform_audit_logs_action_idx
  on wa_platform_audit_logs (action, created_at desc);

alter table account_wa
  add column if not exists reauth_required_at timestamptz;
