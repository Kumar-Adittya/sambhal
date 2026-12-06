import { sql } from "@/lib/db";

/**
 * Idempotent additive DDL for inbox wiring (migration 024).
 * Safe to run on every process boot so code that selects new columns
 * does not fail when migrate has not yet been applied, or when a long-lived
 * PGlite process was started before the migration file existed.
 */
export async function ensureInboxSchema() {
  await sql(`
    alter table conversation_messages
      add column if not exists created_by_user_id uuid references portal_users(id) on delete set null
  `);

  await sql(`
    create table if not exists conversation_audit_events (
      id uuid primary key default gen_random_uuid(),
      account_id uuid not null references accounts(id) on delete cascade,
      conversation_id uuid not null references conversations(id) on delete cascade,
      actor_user_id uuid references portal_users(id) on delete set null,
      event_type text not null,
      from_value text,
      to_value text,
      detail jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now()
    )
  `);

  await sql(`
    create index if not exists conversation_audit_events_conv_idx
      on conversation_audit_events(account_id, conversation_id, created_at desc)
  `);

  await sql(`
    create table if not exists inbox_attachments (
      id uuid primary key default gen_random_uuid(),
      account_id uuid not null references accounts(id) on delete cascade,
      token text not null unique,
      file_name text not null,
      mime_type text not null,
      byte_size int not null,
      content_base64 text not null,
      created_by_user_id uuid references portal_users(id) on delete set null,
      created_at timestamptz not null default now()
    )
  `);

  await sql(`
    create index if not exists inbox_attachments_account_idx
      on inbox_attachments(account_id, created_at desc)
  `);

  await sql(`
    create unique index if not exists conversation_messages_provider_uidx
      on conversation_messages(account_id, provider_message_id)
      where provider_message_id is not null
  `);

  await sql(`
    create index if not exists conversation_messages_conv_created_idx
      on conversation_messages(account_id, conversation_id, created_at asc)
  `);

  await sql(`
    create index if not exists conversations_account_activity_idx
      on conversations(account_id, last_message_at desc nulls last)
  `);

  // Migration 025 — Meta template sync columns (idempotent)
  await sql(`alter table wa_message_templates add column if not exists meta_template_id text`);
  await sql(
    `alter table wa_message_templates add column if not exists components jsonb not null default '[]'::jsonb`,
  );
  await sql(`alter table wa_message_templates add column if not exists rejected_reason text`);
  await sql(`alter table wa_message_templates add column if not exists synced_at timestamptz`);
  await sql(`alter table account_wa add column if not exists templates_synced_at timestamptz`);
  await sql(`alter table account_wa add column if not exists last_wa_error text`);

  // Migration 026 — certification evidence ledger
  const { ensureWaCertificationEvidenceSchema } = await import(
    "@/lib/whatsapp/certification-evidence"
  );
  await ensureWaCertificationEvidenceSchema();

  // Migration 027 — object storage columns + worker leases
  await sql(`alter table inbox_attachments add column if not exists storage_driver text`);
  await sql(`alter table inbox_attachments add column if not exists storage_key text`);
  try {
    await sql(`alter table inbox_attachments alter column content_base64 drop not null`);
  } catch {
    /* PGlite / already nullable */
  }
  const { ensureWorkerLeasesSchema } = await import("@/lib/jobs/worker-lease");
  await ensureWorkerLeasesSchema();
}
